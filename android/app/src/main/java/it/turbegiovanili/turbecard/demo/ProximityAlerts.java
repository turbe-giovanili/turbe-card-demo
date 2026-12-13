package it.turbegiovanili.turbecard.demo;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.os.Build;
import android.util.Log;

final class ProximityAlerts {
    static final String ACTION_TRANSITION = "it.turbegiovanili.turbecard.demo.PROXIMITY";
    static final String EXTRA_STORE = "pilotStore";
    static final String CHANNEL = "convenzioni_vicine";
    static final int RADIUS_METERS = 5_000;
    static final String RADIUS_LABEL = "5 km";
    private static final int SAMPLE_NOTIFICATION_ID = 104;
    private static final int LOCATION_TEST_NOTIFICATION_ID = 106;
    private static final long ALERT_INTERVAL_MS = 60 * 60 * 1000L;
    private static final String ENABLED = "enabled";

    // Coordinates come from the corresponding official Turbe Giovanili directory entries.
    static final Store[] STORES = {
        new Store(101, "pizza-futura", "Pizza Futura", "Via Giuseppe Mazzini 41", 44.4141526, 12.2007310),
        new Store(102, "libreria-scattisparsi", "Libreria Scattisparsi", "Via Sant’Agata 8", 44.4148937, 12.2025284),
        new Store(103, "barbara-liverani-studio", "Barbara Liverani Studio", "Via Girolamo Rossi 21", 44.4200024, 12.2006021),
        new Store(105, "mercato-coperto-ravenna", "Mercato Coperto Ravenna", "Piazza Andrea Costa 6", 44.4187468, 12.1990002)
    };

    private ProximityAlerts() {}

    static final class Store {
        final int id;
        final String slug;
        final String name;
        final String address;
        final double latitude;
        final double longitude;

        Store(int id, String slug, String name, String address, double latitude, double longitude) {
            this.id = id;
            this.slug = slug;
            this.name = name;
            this.address = address;
            this.latitude = latitude;
            this.longitude = longitude;
        }
    }

    static Store store(int id) {
        for (Store store : STORES) {
            if (store.id == id) return store;
        }
        return null;
    }

    private static SharedPreferences settings(Context context) {
        return context.getSharedPreferences("proximity_alerts", Context.MODE_PRIVATE);
    }

    static boolean enabled(Context context) {
        return settings(context).getBoolean(ENABLED, false);
    }

    static boolean hasPermission(Context context, String permission) {
        return context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    static boolean hasPreciseLocation(Context context) {
        return hasPermission(context, Manifest.permission.ACCESS_FINE_LOCATION);
    }

    static boolean hasBackgroundLocation(Context context) {
        return Build.VERSION.SDK_INT < 29 || hasPermission(context, Manifest.permission.ACCESS_BACKGROUND_LOCATION);
    }

    static boolean locationOn(Context context) {
        LocationManager locations = context.getSystemService(LocationManager.class);
        if (Build.VERSION.SDK_INT >= 28) return locations.isLocationEnabled();
        return locations.isProviderEnabled(LocationManager.GPS_PROVIDER)
            || locations.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
    }

    static boolean notificationsOn(Context context) {
        NotificationManager notifications = context.getSystemService(NotificationManager.class);
        NotificationChannel channel = notifications.getNotificationChannel(CHANNEL);
        return notifications.areNotificationsEnabled()
            && (channel == null || channel.getImportance() != NotificationManager.IMPORTANCE_NONE);
    }

    static boolean ready(Context context) {
        return hasPreciseLocation(context) && hasBackgroundLocation(context)
            && locationOn(context) && notificationsOn(context);
    }

    static void createChannel(Context context) {
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Convenzioni vicine",
            NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription("Avvisi per le attività pilota della Turbe Card a Ravenna.");
        context.getSystemService(NotificationManager.class).createNotificationChannel(channel);
    }

    private static PendingIntent transitionIntent(Context context, Store store, int flags) {
        Intent intent = new Intent(context, ProximityReceiver.class)
            .setAction(ACTION_TRANSITION)
            .putExtra(EXTRA_STORE, store.id);
        // LocationManager adds the system's entering/exiting flag to the delivered intent.
        int mutable = Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0;
        return PendingIntent.getBroadcast(context, store.id, intent, flags | mutable);
    }

    private static boolean register(Context context) {
        if (!ready(context)) return false;
        LocationManager locations = context.getSystemService(LocationManager.class);
        try {
            for (Store store : STORES) {
                PendingIntent callback = transitionIntent(context, store, 0);
                locations.removeProximityAlert(callback);
                locations.addProximityAlert(store.latitude, store.longitude, RADIUS_METERS, -1, callback);
            }
            return true;
        } catch (SecurityException | IllegalArgumentException unavailable) {
            Log.w("TurbeCard", "Registrazione avvisi di vicinanza non riuscita", unavailable);
            removeRegistrations(context);
            return false;
        }
    }

    static boolean enable(Context context) {
        createChannel(context);
        if (!register(context)) return false;
        settings(context).edit().putBoolean(ENABLED, true).apply();
        return true;
    }

    static void restore(Context context) {
        if (enabled(context)) register(context);
    }

    static void restoreIfNeeded(Context context) {
        if (!enabled(context)) return;
        for (Store store : STORES) {
            if (transitionIntent(context, store, PendingIntent.FLAG_NO_CREATE) == null) {
                register(context);
                return;
            }
        }
    }

    private static void removeRegistrations(Context context) {
        LocationManager locations = context.getSystemService(LocationManager.class);
        for (Store store : STORES) {
            PendingIntent callback = transitionIntent(context, store, PendingIntent.FLAG_NO_CREATE);
            if (callback == null) continue;
            try {
                locations.removeProximityAlert(callback);
            } catch (SecurityException revoked) {
                // Cancelling the intent also invalidates any queued delivery.
            } finally {
                callback.cancel();
            }
        }
    }

    static void disable(Context context) {
        settings(context).edit().clear().apply();
        removeRegistrations(context);
        NotificationManager notifications = context.getSystemService(NotificationManager.class);
        for (Store store : STORES) notifications.cancel(store.id);
        notifications.cancel(LOCATION_TEST_NOTIFICATION_ID);
    }

    static void notifyArrival(Context context, Store store) {
        if (!enabled(context) || !ready(context)) return;
        long now = System.currentTimeMillis();
        String timestamp = "lastAlert-" + store.id;
        long elapsed = now - settings(context).getLong(timestamp, 0);
        if (elapsed >= 0 && elapsed < ALERT_INTERVAL_MS) return;

        postNotification(context, store.id, store, "Sei vicino a " + store.name,
            "Tocca per vedere la convenzione della Turbe Card.");
        settings(context).edit().putLong(timestamp, now).apply();
    }

    static boolean notifySample(Context context) {
        if (!notificationsOn(context)) return false;
        Store store = STORES[0];
        postNotification(context, SAMPLE_NOTIFICATION_ID, store, "Turbe Card · Notifica di prova",
            "Esempio per " + store.name + ". Tocca per vedere la convenzione.");
        return true;
    }

    static boolean notifyLocationCheck(Context context, Store store) {
        if (!enabled(context) || !notificationsOn(context)) return false;
        postNotification(context, LOCATION_TEST_NOTIFICATION_ID, store, "Turbe Card · Prova dalla tua posizione",
            store.name + " è entro " + RADIUS_LABEL + ". Tocca per vedere la convenzione.");
        return true;
    }

    private static void postNotification(Context context, int id, Store store, String title, String body) {
        Intent openOffer = new Intent(context, MainActivity.class)
            .putExtra(EXTRA_STORE, store.id)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent open = PendingIntent.getActivity(context, id, openOffer,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification notification = new Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_nearby)
            .setContentTitle(title)
            .setContentText(body)
            .setContentIntent(open)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setAutoCancel(true)
            .build();
        context.getSystemService(NotificationManager.class).notify(id, notification);
    }
}
