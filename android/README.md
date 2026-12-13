# Turbe Card per Android

`TurbeCard-demo-0.1.8.apk` è il pacchetto installabile della versione di prova per Android 8 o successivi con Android System WebView aggiornato. Se hai già installato una versione precedente, apri il nuovo file e scegli **Aggiorna**.

Trasferisci l’APK sul telefono e aprilo. Se Android chiede il permesso di installazione, abilitalo per il browser o per l’app File che stai usando. Nell’elenco delle app cerca **Turbe Card Demo**.

Agenda, convenzioni, simulatore, giochi, profilo di prova e **Chi siamo** sono inclusi nell’APK. La Card è gratuita e il simulatore somma gli sconti stimati. Le schede ufficiali si aprono nel browser del telefono. Le iscrizioni e le candidature di prova sono memorizzate sul dispositivo.

## Prova gli avvisi di vicinanza

Dalla Home apri **Avvisi di vicinanza**. Premi **Invia una notifica di prova** per ricevere un esempio nel pannello delle notifiche Android. Per questa prova basta il permesso di inviare notifiche.

1. Al primo avvio, premi **Attiva gli avvisi**. Puoi scegliere **Più tardi** e attivarli dalla Home quando vuoi.
2. Concedi la posizione precisa, la posizione in sottofondo e le notifiche quando richiesto. Su Android 11 o successivo, il pulsante dei permessi apre le impostazioni dell’app. Vai su **Autorizzazioni → Posizione → Consenti sempre** e torna nell’app.
3. Gli avvisi partono appena sono disponibili i permessi e la posizione è accesa. Premi **Controlla adesso** per provare dalla tua posizione. Se sei entro il raggio di prova, l’app invia una notifica per l’attività pilota più vicina.

| Attività | Indirizzo |
|---|---|
| [Pizza Futura](https://www.turbegiovanili.it/directory/pizza-futura/) | Via Giuseppe Mazzini 41 |
| [Libreria Scattisparsi](https://www.turbegiovanili.it/directory/libreria-scattisparsi/) | Via Sant’Agata 8 |
| [Barbara Liverani Studio](https://www.turbegiovanili.it/directory/barbara-liverani-studio/) | Via Girolamo Rossi 21 |
| [Mercato Coperto Ravenna](https://www.turbegiovanili.it/directory/mercato-coperto-ravenna/) | Piazza Andrea Costa 6 |

Il raggio di prova è di 5 km attorno a ciascuna attività. Gli avvisi automatici dipendono dagli aggiornamenti di posizione di Android e possono arrivare più tardi. Ogni avviso automatico si ripete al massimo una volta all’ora per attività. Puoi ripetere il controllo manuale anche da fermo. Tocca la notifica per aprire la convenzione. Le coordinate del telefono restano sul dispositivo. Per spegnere la funzione usa **Disattiva gli avvisi**.

## Profili di prova

| Nome | Email | Password |
|---|---|---|
| Martina Rossi | `martina@turbe.example` | `TurbeDemo26!` |
| Luca Bianchi | `luca@turbe.example` | `TurbeDemo26!` |

Tocca **Profilo**, scegli uno dei nomi e premi **Accedi**.

## Rigenerare l’APK su Windows

Servono un JDK 17 o 21, la piattaforma **Android SDK 35** e i **Build Tools 35.0.0**. Puoi installarli dal gestore SDK di Android Studio. Esegui lo script dalla cartella `android`, tenendola dentro la demo web.

```powershell
./build-apk.ps1
```

Lo script usa `JAVA_HOME` e `ANDROID_SDK_ROOT` se impostati. Per percorsi personalizzati, puoi specificarli direttamente.

```powershell
./build-apk.ps1 -SdkPath 'C:/percorso/Android/Sdk' -JdkPath 'C:/percorso/JDK'
```

Lo script prende automaticamente i file aggiornati della demo, compila il contenitore Android, firma il pacchetto con una chiave di test e verifica la firma. Mantieni la stessa chiave in `.build/demo.keystore` per aggiornare un’installazione di prova esistente. Per distribuire la versione pubblica serve una chiave di rilascio gestita dall’associazione.
