package it.turbegiovanili.turbecard.demo;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.location.LocationManager;

public final class ProximityReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            ProximityAlerts.restore(context);
        } else if (ProximityAlerts.ACTION_TRANSITION.equals(action)
                && intent.getBooleanExtra(LocationManager.KEY_PROXIMITY_ENTERING, false)) {
            ProximityAlerts.Store store = ProximityAlerts.store(intent.getIntExtra(ProximityAlerts.EXTRA_STORE, 0));
            if (store != null) ProximityAlerts.notifyArrival(context, store);
        }
    }
}
