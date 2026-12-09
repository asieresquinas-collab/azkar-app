package es.azkarmudanzas.widgets;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Locale;

/**
 * EL COMPAÑERO (v1.39, 12-nov-2026). Asier: «quiero que Azkarin sea como KITT, el coche fantástico:
 * que me hable en voz alta como si fuera mi compañero de verdad… que me hable él solo sin tocar el
 * móvil y le pueda hablar yo… pero no me vale como lo hicimos la última vez, eso era una castaña».
 *
 * Lo de la otra vez iba dentro de la app-web y Android le cortaba el micro y el sonido. Esto es un
 * servicio de Android de verdad, que Asier ENCIENDE una vez desde la pantalla de la app (así Android
 * le deja usar el micro) y se queda en la barra de avisos:
 *   · cada medio minuto mira si Azkarin tiene algo que decirle por su cuenta (/api/widget/companero);
 *   · si lo hay, lo DICE EN ALTO él solo y se queda ESCUCHANDO la respuesta, sin tocar nada;
 *   · lo que Asier conteste va al mismo cerebro de Azkarin que el chat; si esperaba un «sí», el «sí»
 *     de palabra lo hace (y el servidor quita el que esperaba en Telegram, para no hacerlo dos veces);
 *   · la conversación sigue mientras hable; tras dos escuchas en silencio vuelve a esperar callado.
 * No abre ninguna pantalla. Se apaga con el mismo botón o desde el aviso.
 */
public class CompaneroService extends Service implements RecognitionListener {

    static final String PREF = "companero_on";
    static final String ACCION_APAGAR = "es.azkarmudanzas.widgets.COMPANERO_APAGAR";
    static final String ACCION_PROBAR = "es.azkarmudanzas.widgets.COMPANERO_PROBAR";
    static final int ID_AVISO = 41;
    static final long CADA_MS = 30000;
    static final int VERSION = 46;
    static volatile boolean vivo = false;
    static volatile String ultimoEstado = "";

    static final int REPOSO = 0, HABLANDO = 1, ESCUCHANDO = 2, PENSANDO = 3, SONANDO = 4;
    int fase = REPOSO;
    // ── v1.41 · LA LLAMADA DE AZKARIN (20-nov-2026). Asier: «que me suene como una llamada, con el sonido que tengo de llamadas;
    //  la cojo y hablo con él sin tocar el móvil y sin mirar, y que le pueda interrumpir… lo más fluido posible».
    //  · Cuando Azkarin tiene algo que decir, SUENA (el tono de llamada del móvil) con la pantalla de llamada (también bloqueado).
    //  · «Coger» (pantalla, aviso o botón de los cascos) → lo dice y se queda en conversación. «Colgar» o no cogerla → lo deja
    //    para dentro de un cuarto de hora.
    //  · EN LLAMADA el micro sigue abierto mientras él habla: si Asier dice algo que no es el eco de lo que está diciendo
    //    Azkarin, se calla al momento y le escucha (interrumpir). Los silencios se cortan antes (1,5 s) para que vaya ágil.
    static final String PREF_LLAMAR = "companero_llamar";
    static final String ACCION_COGER = "es.azkarmudanzas.widgets.LLAMADA_COGER";
    static final String ACCION_COLGAR = "es.azkarmudanzas.widgets.LLAMADA_COLGAR";
    static final String ACCION_LLAMAR = "es.azkarmudanzas.widgets.LLAMADA_LLAMAR";   // le llama Asier
    static final int ID_LLAMADA = 42;
    static final long SUENA_MS = 35000, LUEGO_MS = 15 * 60000;
    static volatile boolean enLlamada = false;
    static volatile boolean sonando = false;
    static volatile CompaneroService yo = null;
    android.media.Ringtone tono;
    String textoLlamada = null;
    String diciendo = "";            // lo que está diciendo ahora (para no confundir su eco con Asier)
    boolean recAbierto = false;      // el micro está abierto (también mientras habla, en llamada)
    final java.util.HashMap<String, Long> luego = new java.util.HashMap<String, Long>();
    static boolean llamarEncendido(Context c) { return Datos.prefs(c).getBoolean(PREF_LLAMAR, true); }
    // ── v1.41 · el oído de la llamada (Oido.java): micro en modo llamada con cancelador de eco, y la voz detectada por volumen ──
    Oido oido;
    boolean conTubo = false;         // el sonido limpio va al reconocedor por una tubería (Android 13 o más)
    boolean huboVoz = false;         // en esta escucha ya ha hablado
    boolean interrumpio = false;     // esta escucha empezó cortándole
    long sesionDesde = 0;
    int turno = 0;                   // para tirar lo que llegue tarde (colgó, o habló encima)
    // v1.46 · LA LLAMADA HABLA SEGÚN ESCRIBE: lo que Azkarin lleva escrito se pide cada segundo y cada frase entera se dice ya
    static volatile String trozosId = null;
    int turnoCortado = -1;           // el turno en el que Asier habló encima (lo que llegue de ese turno ya no se dice)
    boolean encolar = false;         // decir detrás de lo que ya está diciendo (no cortarlo)
    final java.util.List<String> dichasTurno = new java.util.ArrayList<String>();
    android.os.ParcelFileDescriptor tuboLectura;
    Handler ui = new Handler(Looper.getMainLooper());
    TextToSpeech tts;
    boolean ttsListo = false;
    SpeechRecognizer rec;
    PowerManager.WakeLock despierto;
    AudioManager audio;
    JSONArray historial = new JSONArray();
    JSONObject accionPendiente = null;
    String idActual = null;          // lo de la cola que se está diciendo
    boolean resuelto = false;        // si lo de la cola ya se contestó de palabra (sí / no)
    int vacias = 0;                  // escuchas seguidas sin voz
    boolean mirando = false;
    String pendienteDeDecir = null;  // si la voz aún no estaba lista
    // v1.40 · lo que de verdad oye el micro (para verlo desde fuera): el parcial más largo, el volumen máximo y los últimos sucesos
    String mejorParcial = "";
    float rmsMax = -99f;
    static final java.util.LinkedList<String> diario = new java.util.LinkedList<String>();
    static void apunta(String que) {
        synchronized (diario) { diario.add((System.currentTimeMillis() / 1000) + " " + que + (enLlamada && pantallaApagada() ? " ·apag" : "")); while (diario.size() > 14) diario.removeFirst(); }
    }
    /** v1.45 · para saber desde fuera si un fallo pasó con la pantalla apagada. */
    static boolean pantallaApagada() {
        try { CompaneroService s = yo; if (s == null) return false; return !((PowerManager) s.getSystemService(Context.POWER_SERVICE)).isInteractive(); } catch (Exception e) { return false; }
    }
    // v1.45 · Asier (20-nov): «tampoco habla cuando tengo la pantalla bloqueada». Con la pantalla apagada el móvil duerme el wifi
    // y corta la conexión a media respuesta: en llamada se le pide que no lo duerma.
    android.net.wifi.WifiManager.WifiLock wifi;
    void wifiDespierto(boolean si) {
        try {
            if (si) {
                if (wifi == null) { wifi = ((android.net.wifi.WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE)).createWifiLock(android.net.wifi.WifiManager.WIFI_MODE_FULL_HIGH_PERF, "azkar:llamada"); wifi.setReferenceCounted(false); }
                wifi.acquire();
            } else if (wifi != null && wifi.isHeld()) wifi.release();
        } catch (Exception e) { /* sin él también va */ }
    }
    static String diarioTexto() {
        StringBuilder b = new StringBuilder();
        synchronized (diario) { for (String x : diario) { if (b.length() > 0) b.append(" | "); b.append(x); } }
        return b.toString();
    }
    /** Una palabra suelta de relleno no es una frase: el reconocedor de Google la «oye» en un ruido o un pitido. */
    static boolean esRuido(String t) {
        String x = t.toLowerCase(Locale.ROOT).replaceAll("[^a-záéíóúüñ ]", "").trim();
        return x.isEmpty() || x.matches("^(pero|eh|em|mm+|ah|oh|y|a|o|e|que|qué|es|el|la|de|en|pues|bueno|hola)$");
    }

    static boolean encendido(Context c) { return Datos.prefs(c).getBoolean(PREF, false); }

    /** Encender desde una pantalla a la vista (así Android deja usar el micro al servicio). */
    static void encender(Context c) {
        Datos.prefs(c).edit().putBoolean(PREF, true).apply();
        Intent i = new Intent(c, CompaneroService.class);
        try {
            if (Build.VERSION.SDK_INT >= 26) Context.class.getMethod("startForegroundService", Intent.class).invoke(c, i);
            else c.startService(i);
        } catch (Exception e) { try { c.startService(i); } catch (Exception e2) { ultimoEstado = "no ha arrancado: " + e2.getMessage(); } }
    }
    static void apagar(Context c) {
        Datos.prefs(c).edit().putBoolean(PREF, false).apply();
        try { c.stopService(new Intent(c, CompaneroService.class)); } catch (Exception e) { /* nada */ }
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public void onCreate() {
        super.onCreate();
        vivo = true; yo = this;
        audio = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        try { startForeground(ID_AVISO, aviso("Estoy contigo. Te hablo cuando tenga algo.")); } catch (Exception e) { ultimoEstado = "sin aviso fijo: " + e.getMessage(); }
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            despierto = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "azkar:companero");
            despierto.setReferenceCounted(false);
            despierto.acquire();
        } catch (Exception e) { /* sin él también va, con la pantalla encendida */ }
        tts = new TextToSpeech(this, new TextToSpeech.OnInitListener() {
            @Override public void onInit(int st) {
                ttsListo = (st == TextToSpeech.SUCCESS);
                if (ttsListo) {
                    try { tts.setLanguage(new Locale("es", "ES")); } catch (Exception e) { /* nada */ }
                    try { tts.setSpeechRate(1.3f); } catch (Exception e) { /* nada */ }
                    if (pendienteDeDecir != null) { final String t = pendienteDeDecir; pendienteDeDecir = null; ui.post(new Runnable() { @Override public void run() { di(t); } }); }
                } else ultimoEstado = "la voz del móvil no arranca";
            }
        });
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onError(String id) { if (!"azk_comp".equals(id)) return; ui.post(new Runnable() { @Override public void run() { trasHablar(); } }); }
            @Override public void onDone(String id) { if (!"azk_comp".equals(id)) return; ui.post(new Runnable() { @Override public void run() { trasHablar(); } }); }
        });
        ui.postDelayed(vuelta, 4000);
        ultimoEstado = "encendido";
    }

    @Override
    public int onStartCommand(Intent i, int flags, int id) {
        String a = i == null ? null : i.getAction();
        if (ACCION_APAGAR.equals(a)) { apagar(this); stopSelf(); return START_NOT_STICKY; }
        if (ACCION_COGER.equals(a)) { coger(); return START_STICKY; }
        if (ACCION_COLGAR.equals(a)) { colgar(); return START_STICKY; }
        if (ACCION_LLAMAR.equals(a) && fase == REPOSO) {
            historial = new JSONArray(); accionPendiente = null; idActual = null; resuelto = false; vacias = 0;
            enLlamada = true;
            wifiDespierto(true);
            iniciarOido();
            abrirPantalla();
            di("Dime.");
            return START_STICKY;
        }
        if (ACCION_PROBAR.equals(a) && fase == REPOSO) {
            historial = new JSONArray(); accionPendiente = null; idActual = null; resuelto = false; vacias = 0;
            di("Hola Asier, soy Azkarin. Ya estoy contigo. Dime algo y te contesto.");
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        vivo = false; yo = null; enLlamada = false; sonando = false;
        pararTono();
        ui.removeCallbacksAndMessages(null);
        try { if (rec != null) rec.destroy(); } catch (Exception e) { /* nada */ }
        try { if (tts != null) { tts.stop(); tts.shutdown(); } } catch (Exception e) { /* nada */ }
        try { if (despierto != null && despierto.isHeld()) despierto.release(); } catch (Exception e) { /* nada */ }
        wifiDespierto(false);
        try { audio.abandonAudioFocus(null); } catch (Exception e) { /* nada */ }
        ultimoEstado = "apagado";
        super.onDestroy();
    }

    // ── el aviso fijo (obligatorio en Android para que el servicio siga vivo) ──
    Notification aviso(String texto) {
        String canal = "companero";
        if (Build.VERSION.SDK_INT >= 26) {
            try { // NotificationChannel es de la API 26 y esto se compila con la 25: por reflexión
                Class<?> nc = Class.forName("android.app.NotificationChannel");
                Object ch = nc.getConstructor(String.class, CharSequence.class, int.class).newInstance(canal, "Azkarin · compañero", 2 /* IMPORTANCE_LOW */);
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                NotificationManager.class.getMethod("createNotificationChannel", nc).invoke(nm, ch);
            } catch (Exception e) { /* nada */ }
        }
        Notification.Builder b = new Notification.Builder(this);
        if (Build.VERSION.SDK_INT >= 26) { try { Notification.Builder.class.getMethod("setChannelId", String.class).invoke(b, canal); } catch (Exception e) { /* nada */ } }
        int f = Build.VERSION.SDK_INT >= 23 ? 0x04000000 /* FLAG_IMMUTABLE */ : 0;
        PendingIntent abrir = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), f);
        PendingIntent apagar = PendingIntent.getService(this, 1, new Intent(this, CompaneroService.class).setAction(ACCION_APAGAR), f);
        b.setSmallIcon(R.drawable.azkarin).setContentTitle("Azkarin · compañero").setContentText(texto).setOngoing(true).setContentIntent(abrir)
         .addAction(0, "APAGAR", apagar);
        if (enLlamada) b.addAction(0, "COLGAR", PendingIntent.getService(this, 3, new Intent(this, CompaneroService.class).setAction(ACCION_COLGAR), f));
        return b.build();
    }
    void estado(String t) {
        ultimoEstado = t;
        try { ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).notify(ID_AVISO, aviso(t)); } catch (Exception e) { /* nada */ }
    }

    // ── cada medio minuto: ¿tiene Azkarin algo que decirme? ──
    final Runnable vuelta = new Runnable() {
        @Override public void run() {
            if (!vivo) return;
            ui.postDelayed(this, CADA_MS);
            if (fase != REPOSO || mirando) return;
            mirando = true;
            new Thread(new Runnable() { @Override public void run() {
                JSONObject j = null;
                try { j = Datos.companero(CompaneroService.this); } catch (Exception e) { j = null; }
                final JSONObject r = j;
                ui.post(new Runnable() { @Override public void run() {
                    mirando = false;
                    if (r == null || !r.optBoolean("hay") || fase != REPOSO) return;
                    String texto = r.optString("texto", "").trim();
                    if (texto.isEmpty()) return;
                    String idN = r.optString("id", null);
                    Long hasta = idN == null ? null : luego.get(idN);
                    if (hasta != null && System.currentTimeMillis() < hasta) return;   // v1.41 · colgó o no la cogió: para luego
                    historial = new JSONArray(); vacias = 0; resuelto = false;
                    idActual = idN;
                    accionPendiente = r.optJSONObject("accion");
                    if (llamarEncendido(CompaneroService.this)) { sonar(texto); return; }   // v1.41 · suena como una llamada
                    mete("assistant", texto);
                    di(texto);
                } });
            } }).start();
        }
    };

    void mete(String rol, String texto) {
        try { JSONObject m = new JSONObject(); m.put("role", rol); m.put("content", texto); historial.put(m); while (historial.length() > 12) historial.remove(0); } catch (Exception e) { /* nada */ }
    }

    /** v1.40 · Asier: «cuando me hable por el widget, que no me diga el consumo de IA en cada mensaje». Quita la coletilla del
     *  final (el punto de color con el gasto, o el aviso de pago) antes de leer en voz. En pantalla se sigue viendo. */
    static String sinConsumo(String t) {
        return String.valueOf(t == null ? "" : t)
            .replaceAll("(?s)\\s*[\\x{1F534}\\x{1F7E0}-\\x{1F7EB}\\x{26AA}\\x{26AB}][ \\t]*(?:[0-9]\\x{FE0F}?\\x{20E3}|[ ,.\\x{FE0F}])+\\s*$", "")
            .replaceAll("(?s)\\s*\\x{1F4B8}[^\\n]*$", "").trim();
    }

    static String paraVoz(String t) {
        return sinConsumo(t)
            .replaceAll("(?is)<br\\s*/?>", ". ").replaceAll("(?is)</?[a-z][^>]*>", "")
            .replaceAll("\\[([^\\]]*)\\]\\([^)]*\\)", "$1")
            .replaceAll("https?://\\S+", "")
            .replaceAll("\\*\\*|__|`|#+", "")
            .replaceAll("[\\x{1F000}-\\x{1FAFF}\\x{2600}-\\x{27BF}\\x{FE0F}]", "")
            .replaceAll("\\s*\\n+\\s*", ". ").replaceAll("[ \\t]+", " ").trim();
    }

    // ── hablar ──
    void di(String texto) {
        String t = paraVoz(texto);
        if (t.isEmpty() && encolar) { encolar = false; fase = HABLANDO; try { tts.playSilentUtterance(60, TextToSpeech.QUEUE_ADD, "azk_comp"); } catch (Exception e) { trasHablar(); } return; }   // v1.46 · lo dicho a trozos ya era todo: al acabar la cola, a escuchar
        if (t.isEmpty()) { fase = HABLANDO; trasHablar(); return; }
        if (!ttsListo) { pendienteDeDecir = texto; return; }
        fase = HABLANDO;
        diciendo = t.toLowerCase(Locale.ROOT);
        estado("Te estoy hablando…");
        if (!enLlamada) { try { if (rec != null) rec.cancel(); } catch (Exception e) { /* nada */ } recAbierto = false; }
        try { audio.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK); } catch (Exception e) { /* nada */ }
        try {
            if (t.length() > 3500) t = t.substring(0, 3500);
            Bundle pv = null;
            if (enLlamada && conTubo && oido != null) {
                // v1.41 · por el canal de llamada: es el que el cancelador de eco sabe quitar del micro
                pv = new Bundle(); pv.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_VOICE_CALL);
                try { if (rec != null) rec.cancel(); } catch (Exception e) { /* nada */ }
                recAbierto = false;
                oido.conectar(null, false); oido.reinicia();
                oido.ttsDesde = System.currentTimeMillis(); oido.hablandoTts = true;
            }
            tts.speak(t, encolar ? TextToSpeech.QUEUE_ADD : TextToSpeech.QUEUE_FLUSH, pv, "azk_comp");
            encolar = false;
        } catch (Exception e) { encolar = false; trasHablar(); }
        // v1.41 · sin tubería (móviles viejos): el micro del reconocedor se abre mientras habla (para poder interrumpirle)
        if (enLlamada && !conTubo) ui.postDelayed(new Runnable() { @Override public void run() { if (vivo && enLlamada && fase == HABLANDO && !recAbierto) abrirMicro(); } }, 700);
    }

    // ── v1.41 · sonar, coger, colgar ──
    void sonar(String texto) {
        textoLlamada = texto;
        fase = SONANDO; sonando = true;
        estado("Te estoy llamando…");
        try {
            android.net.Uri u = android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_RINGTONE);
            tono = android.media.RingtoneManager.getRingtone(this, u);
            if (tono != null) {
                try { tono.setStreamType(AudioManager.STREAM_RING); } catch (Exception e) { /* nada */ }
                try { android.media.Ringtone.class.getMethod("setLooping", boolean.class).invoke(tono, true); } catch (Exception e) { /* antes de Android 9 suena una vez */ }
                tono.play();
            }
        } catch (Exception e) { apunta("sin tono " + e.getMessage()); }
        try {
            android.os.Vibrator v = (android.os.Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null && audio.getRingerMode() != AudioManager.RINGER_MODE_SILENT) v.vibrate(new long[] { 0, 700, 900 }, 0);
        } catch (Exception e) { /* nada */ }
        avisoLlamada();
        ui.postDelayed(noCogida, SUENA_MS);
    }
    final Runnable noCogida = new Runnable() { @Override public void run() { if (vivo && fase == SONANDO) { apunta("no cogida"); colgar(); } } };
    void pararTono() {
        try { if (tono != null && tono.isPlaying()) tono.stop(); } catch (Exception e) { /* nada */ }
        tono = null;
        try { android.os.Vibrator v = (android.os.Vibrator) getSystemService(Context.VIBRATOR_SERVICE); if (v != null) v.cancel(); } catch (Exception e) { /* nada */ }
        try { ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).cancel(ID_LLAMADA); } catch (Exception e) { /* nada */ }
        ui.removeCallbacks(noCogida);
        sonando = false;
    }
    /** El aviso de llamada: a pantalla completa con el móvil bloqueado; con el móvil en uso, arriba con «Coger» y «Colgar». */
    void avisoLlamada() {
        String canal = "llamada";
        if (Build.VERSION.SDK_INT >= 26) {
            try {
                Class<?> nc = Class.forName("android.app.NotificationChannel");
                Object ch = nc.getConstructor(String.class, CharSequence.class, int.class).newInstance(canal, "Azkarin · llamada", 4 /* IMPORTANCE_HIGH */);
                nc.getMethod("setSound", android.net.Uri.class, Class.forName("android.media.AudioAttributes")).invoke(ch, null, null);   // el tono lo pone el servicio
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                NotificationManager.class.getMethod("createNotificationChannel", nc).invoke(nm, ch);
            } catch (Exception e) { /* nada */ }
        }
        int f = Build.VERSION.SDK_INT >= 23 ? 0x04000000 : 0;
        PendingIntent pantalla = PendingIntent.getActivity(this, 4, new Intent(this, LlamadaActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), f | PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent coger = PendingIntent.getService(this, 5, new Intent(this, CompaneroService.class).setAction(ACCION_COGER), f);
        PendingIntent colgar = PendingIntent.getService(this, 6, new Intent(this, CompaneroService.class).setAction(ACCION_COLGAR), f);
        Notification.Builder b = new Notification.Builder(this);
        if (Build.VERSION.SDK_INT >= 26) { try { Notification.Builder.class.getMethod("setChannelId", String.class).invoke(b, canal); } catch (Exception e) { /* nada */ } }
        b.setSmallIcon(R.drawable.azkarin).setContentTitle("Azkarin te llama").setContentText("Tiene algo que decirte").setOngoing(true)
         .setPriority(Notification.PRIORITY_MAX).setCategory(Notification.CATEGORY_CALL).setFullScreenIntent(pantalla, true).setContentIntent(pantalla)
         .addAction(0, "COGER", coger).addAction(0, "COLGAR", colgar);
        try { ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).notify(ID_LLAMADA, b.build()); } catch (Exception e) { apunta("sin aviso de llamada"); }
    }
    void abrirPantalla() {
        try { startActivity(new Intent(this, LlamadaActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception e) { /* con el móvil bloqueado puede no dejar: queda el aviso */ }
    }
    void coger() {
        if (fase != SONANDO) return;
        pararTono();
        apunta("cogida");
        enLlamada = true;
        wifiDespierto(true);
        iniciarOido();
        String t = textoLlamada == null ? "Dime." : textoLlamada; textoLlamada = null;
        mete("assistant", t);
        di(t);
    }
    void colgar() {
        boolean sinCoger = (fase == SONANDO);
        pararTono();
        if (sinCoger && idActual != null) luego.put(idActual, System.currentTimeMillis() + LUEGO_MS);
        try { if (tts != null) tts.stop(); } catch (Exception e) { /* nada */ }
        try { if (rec != null) rec.cancel(); } catch (Exception e) { /* nada */ }
        recAbierto = false; textoLlamada = null;
        apunta(sinCoger ? "colgada sin coger" : "colgada");
        reposo(null);
    }
    /** ¿Lo que se oye es Asier, o es el eco de lo que está diciendo Azkarin? Asier: dos palabras o más que Azkarin no está diciendo,
     *  o una orden corta («para», «espera», «calla», «oye», «azkarin», «no»). */
    boolean esAsier(String oido) {
        String x = oido.toLowerCase(Locale.ROOT).replaceAll("[^a-záéíóúüñ0-9 ]", " ").trim();
        if (x.isEmpty()) return false;
        if (x.matches("^(para|espera|calla|c[aá]llate|oye|azkarin|no|vale|ya|un momento)\\b.*") && diciendo.indexOf(x.split(" +")[0]) < 0) return true;
        int nuevas = 0;
        for (String w : x.split(" +")) { if (w.length() >= 3 && diciendo.indexOf(w) < 0) nuevas++; }
        return nuevas >= 2;
    }
    /** v1.41 · con el cancelador de eco se confía más: solo es eco si TODO lo oído (dos palabras o más) lo estaba diciendo Azkarin. */
    boolean esEco(String oidoTxt) {
        String x = oidoTxt.toLowerCase(Locale.ROOT).replaceAll("[^a-záéíóúüñ0-9 ]", " ").trim();
        int n = 0;
        for (String w : x.split(" +")) { if (w.length() < 3) continue; if (diciendo.indexOf(w) < 0) return false; n++; }
        return n >= 2;
    }

    // ── v1.41 · el oído de la llamada ──
    void iniciarOido() {
        fallosTubo = 0;
        // v1.43 · Asier (20-nov): «sale la llamada pero no me oye, estoy con cascos». Con cascos no hay eco que quitar: se oye por
        //  el micro de siempre (el del reconocedor, que es el que ya le oía bien), sin modo llamada ni tubería.
        boolean cascos = conCascos();
        conTubo = !cascos && Build.VERSION.SDK_INT >= 33 && !Datos.prefs(this).getBoolean("sin_tubo", false);
        if (!conTubo) { apunta(cascos ? "oído clásico (cascos)" : "oído clásico"); return; }
        try { audio.setMode(AudioManager.MODE_IN_COMMUNICATION); } catch (Exception e) { /* nada */ }
        try {
            if (audio.isBluetoothA2dpOn() && audio.isBluetoothScoAvailableOffCall()) { audio.startBluetoothSco(); audio.setBluetoothScoOn(true); }   // el manos libres del coche o los cascos
            else audio.setSpeakerphoneOn(!audio.isWiredHeadsetOn());
        } catch (Exception e) { /* nada */ }
        oido = new Oido(new Oido.Escucha() {
            @Override public void vozEmpieza() { ui.post(new Runnable() { @Override public void run() { vozEmpiezaUi(); } }); }
            @Override public void vozAcaba() { ui.post(new Runnable() { @Override public void run() { vozAcabaUi(); } }); }
            @Override public void fallo(final String que) { ui.post(new Runnable() { @Override public void run() { apunta("oído: " + que); aClasico(); } }); }
        });
        oido.start();
        ui.postDelayed(new Runnable() { @Override public void run() { if (oido != null) apunta("oído eco=" + oido.conEco + " ruido=" + oido.conRuido); } }, 1500);
    }
    int fallosTubo = 0;
    /** ¿Hay cascos puestos (de cable o Bluetooth)? */
    boolean conCascos() {
        try { if (audio.isWiredHeadsetOn() || audio.isBluetoothA2dpOn() || audio.isBluetoothScoOn()) return true; } catch (Exception e) { /* nada */ }
        try {
            android.media.AudioDeviceInfo[] ds = audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
            for (android.media.AudioDeviceInfo d : ds) { int t = d.getType(); if (t == 3 || t == 4 || t == 7 || t == 8 || t == 22 || t == 23 || t == 26 || t == 27) return true; }
        } catch (Throwable e) { /* nada */ }
        return false;
    }
    void pararOido() {
        if (oido != null) { oido.parar(); oido = null; }
        try { if (tuboLectura != null) tuboLectura.close(); } catch (Exception e) { /* nada */ }
        tuboLectura = null;
        if (conTubo) { try { audio.stopBluetoothSco(); audio.setBluetoothScoOn(false); audio.setSpeakerphoneOn(false); audio.setMode(AudioManager.MODE_NORMAL); } catch (Exception e) { /* nada */ } }
        conTubo = false;
    }
    /** Algo del oído nuevo no va en este móvil: se sigue con el de antes (y si el reconocedor no admite la tubería, ya no se intenta más). */
    void aClasico() {
        if (!conTubo) return;
        pararOido();
        if (vivo && enLlamada && fase == ESCUCHANDO) escuchar();
    }
    void vozEmpiezaUi() {
        if (!vivo || !enLlamada || oido == null) return;
        if (fase == HABLANDO) {            // le corta: se calla YA y escucha, con el último segundo para no perder el principio
            interrumpio = true;
            interrumpido();
            abrirSesion(true);
        } else if (fase == ESCUCHANDO) huboVoz = true;
    }
    void vozAcabaUi() {
        if (!vivo || !enLlamada || oido == null || fase != ESCUCHANDO || !huboVoz || !oido.conectado()) return;
        oido.cerrarSalida();               // ha terminado la frase: se le dice al reconocedor que no hay más, y contesta antes
        final int miTurno = turno;
        ui.postDelayed(new Runnable() { @Override public void run() { if (vivo && fase == ESCUCHANDO && turno == miTurno && recAbierto) { try { rec.cancel(); } catch (Exception e) { /* nada */ } onError(SpeechRecognizer.ERROR_NO_MATCH); } } }, 5000);
    }
    /** Una escucha con el sonido limpio del oído (sin el eco de Azkarin) por la tubería. */
    void abrirSesion(boolean conPrevio) {
        try {
            if (rec == null) { rec = SpeechRecognizer.createSpeechRecognizer(this); rec.setRecognitionListener(this); }
            try { rec.cancel(); } catch (Exception e) { /* nada */ }
            try { if (tuboLectura != null) tuboLectura.close(); } catch (Exception e) { /* nada */ }
            android.os.ParcelFileDescriptor[] t = android.os.ParcelFileDescriptor.createPipe();
            tuboLectura = t[0];
            Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-ES");
            i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
            i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            i.putExtra("android.speech.extra.AUDIO_SOURCE", t[0]);                       // Android 13: el sonido se lo damos nosotros
            i.putExtra("android.speech.extra.AUDIO_SOURCE_CHANNEL_COUNT", 1);
            i.putExtra("android.speech.extra.AUDIO_SOURCE_ENCODING", android.media.AudioFormat.ENCODING_PCM_16BIT);
            i.putExtra("android.speech.extra.AUDIO_SOURCE_SAMPLING_RATE", Oido.HZ);
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L);
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L);
            mejorParcial = ""; rmsMax = -99f;
            huboVoz = conPrevio; if (!conPrevio) { interrumpio = false; oido.reinicia(); }
            oido.hablandoTts = false;
            sesionDesde = System.currentTimeMillis();
            recAbierto = true;
            rec.startListening(i);
            oido.conectar(new android.os.ParcelFileDescriptor.AutoCloseOutputStream(t[1]), conPrevio);
            final int miTurno = turno;   // si en doce segundos no dice nada, cuenta como silencio
            ui.postDelayed(new Runnable() { @Override public void run() { if (vivo && enLlamada && fase == ESCUCHANDO && turno == miTurno && !huboVoz) { try { rec.cancel(); } catch (Exception e) { /* nada */ } onError(SpeechRecognizer.ERROR_SPEECH_TIMEOUT); } } }, 12000);
        } catch (Exception e) { apunta("tubería: " + e.getMessage()); aClasico(); }
    }

    void interrumpido() {
        apunta("interrumpido");
        turnoCortado = turno;
        if (idActual != null && !resuelto) { final String id = idActual; new Thread(new Runnable() { @Override public void run() { Datos.companeroOido(CompaneroService.this, id, "dicho"); } }).start(); }
        try { tts.stop(); } catch (Exception e) { /* nada */ }
        if (oido != null) oido.hablandoTts = false;
        fase = ESCUCHANDO;
        estado("Te escucho…");
    }

    void trasHablar() {
        if (!vivo) return;
        apunta("dicho");
        // lo de la cola ya está dicho: que el servidor no lo repita
        if (idActual != null && !resuelto) { final String id = idActual; new Thread(new Runnable() { @Override public void run() { Datos.companeroOido(CompaneroService.this, id, "dicho"); } }).start(); }
        if (fase != HABLANDO) return;   // v1.41 · le interrumpieron: ya está escuchando
        if (oido != null) oido.hablandoTts = false;
        if (enLlamada && recAbierto) { fase = ESCUCHANDO; estado(accionPendiente != null ? "Te escucho: ¿sí o no?" : "Te escucho…"); return; }
        ui.postDelayed(new Runnable() { @Override public void run() { if (vivo) escuchar(); } }, enLlamada ? 150 : 500);   // v1.40: medio segundo, que no se oiga a sí mismo
    }

    // ── escuchar ──
    void escuchar() {
        if (!vivo) return;
        fase = ESCUCHANDO;
        estado(accionPendiente != null ? "Te escucho: ¿sí o no?" : "Te escucho…");
        abrirMicro();
    }
    void abrirMicro() {
        if (!vivo) return;
        if (enLlamada && conTubo && oido != null) { abrirSesion(false); return; }   // v1.41 · en llamada, por el oído con cancelador de eco
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { reposo("el móvil no tiene el reconocimiento de voz de Google"); return; }
        if (Build.VERSION.SDK_INT >= 23 && checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != android.content.pm.PackageManager.PERMISSION_GRANTED) { reposo("falta el permiso del micrófono: abre Azkar Widgets y acéptalo"); return; }
        try {
            if (rec == null) { rec = SpeechRecognizer.createSpeechRecognizer(this); rec.setRecognitionListener(this); }
            Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-ES");
            i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
            i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);   // v1.40: como la burbuja (que oye bien)
            mejorParcial = ""; rmsMax = -99f;
            long sil = enLlamada ? 1500L : 4000L;   // v1.41 · en llamada, más ágil
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, sil);
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, sil);
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, sil);
            recAbierto = true;
            rec.startListening(i);
        } catch (Exception e) { reposo("no he podido abrir el micro: " + e.getMessage()); }
    }

    void reposo(String porque) {
        apunta("reposo" + (porque == null ? "" : " " + porque));
        fase = REPOSO; vacias = 0; idActual = null; accionPendiente = null; enLlamada = false; recAbierto = false; turno++; interrumpio = false;
        pararOido();
        wifiDespierto(false);
        try { audio.abandonAudioFocus(null); } catch (Exception e) { /* nada */ }
        estado(porque == null ? "Estoy contigo. Te hablo cuando tenga algo." : "En espera · " + porque);
    }

    @Override public void onReadyForSpeech(Bundle p) { }
    @Override public void onBeginningOfSpeech() { }
    @Override public void onRmsChanged(float r) { if (r > rmsMax) rmsMax = r; }
    @Override public void onBufferReceived(byte[] b) { }
    @Override public void onEndOfSpeech() { }
    @Override public void onEvent(int t, Bundle p) { }
    @Override public void onPartialResults(Bundle p) {
        try {
            ArrayList<String> l = p.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (l == null || l.isEmpty()) return;
            if (fase == HABLANDO) { if (enLlamada && esAsier(l.get(0))) { mejorParcial = l.get(0); interrumpido(); } return; }   // v1.41 · interrumpir
            if (l.get(0).length() > mejorParcial.length()) mejorParcial = l.get(0);
        } catch (Exception e) { /* nada */ }
    }

    @Override
    public void onError(int e) {
        recAbierto = false;
        if (oido != null) oido.cerrarSalida();
        // v1.41 · el reconocedor de este móvil no admite la tubería (falla nada más abrir, sin que nadie hable): al oído de antes, para siempre
        if (vivo && enLlamada && conTubo && fase == ESCUCHANDO && !huboVoz && e != SpeechRecognizer.ERROR_NO_MATCH && e != SpeechRecognizer.ERROR_SPEECH_TIMEOUT
            && e != SpeechRecognizer.ERROR_RECOGNIZER_BUSY && System.currentTimeMillis() - sesionDesde < 2500) {
            apunta("sin tubería (" + e + ")");
            Datos.prefs(this).edit().putBoolean("sin_tubo", true).apply();
            aClasico();
            return;
        }
        if (vivo && enLlamada && conTubo && fase == HABLANDO) return;
        if (vivo && enLlamada && fase == HABLANDO) {   // v1.41 · mientras habla, el micro se vuelve a abrir sin contar silencios
            ui.postDelayed(new Runnable() { @Override public void run() { if (vivo && enLlamada && fase == HABLANDO && !recAbierto) abrirMicro(); } }, 400);
            return;
        }
        if (!vivo || fase != ESCUCHANDO) return;
        apunta("error " + e + " vol " + Math.round(rmsMax));
        // v1.43 · el oído nuevo no saca nada dos veces seguidas en este móvil: se sigue con el de siempre (y si había voz y aun así
        //  el reconocedor no entendió nada, es que no admite la tubería: ya no se intenta más).
        if (enLlamada && conTubo && (e == SpeechRecognizer.ERROR_NO_MATCH || e == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) && mejorParcial.isEmpty() && ++fallosTubo >= 2) {
            apunta("oído nuevo sin fruto" + (huboVoz ? " (con voz)" : ""));
            if (huboVoz) Datos.prefs(this).edit().putBoolean("sin_tubo", true).apply();
            aClasico();
            return;
        }
        if (e == SpeechRecognizer.ERROR_NO_MATCH || e == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) {
            vacias++;
            if (vacias >= (enLlamada ? 5 : 2)) { reposo(null); return; }   // se ha callado: a esperar otra vez, sin pitar más (en llamada aguanta más)
            ui.postDelayed(new Runnable() { @Override public void run() { if (vivo && fase == ESCUCHANDO) escuchar(); } }, enLlamada ? 300 : 1200);
            return;
        }
        if (e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) { reposo("Android no me deja el micro: abre Azkar Widgets, apaga y enciende el compañero"); return; }
        if (e == SpeechRecognizer.ERROR_RECOGNIZER_BUSY) { ui.postDelayed(new Runnable() { @Override public void run() { if (vivo && fase == ESCUCHANDO) escuchar(); } }, 1500); return; }
        vacias++;
        if (vacias >= 3) { reposo("fallo del micro (" + e + ")"); return; }
        ui.postDelayed(new Runnable() { @Override public void run() { if (vivo && fase == ESCUCHANDO) escuchar(); } }, 1500);
    }

    @Override
    public void onResults(Bundle p) {
        if (!vivo) return;
        recAbierto = false;
        if (oido != null) oido.cerrarSalida();
        ArrayList<String> l = p.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        // v1.41 · le «cortó» pero lo oído es solo lo que estaba diciendo Azkarin (eco que se ha colado): no es Asier, se sigue escuchando
        if (enLlamada && conTubo && interrumpio && l != null && !l.isEmpty() && esEco(l.get(0))) { apunta("era eco"); interrumpio = false; onError(SpeechRecognizer.ERROR_NO_MATCH); return; }
        if (fase == HABLANDO) {   // v1.41 · lo oído mientras hablaba: o es Asier (se calla y sigue con ello) o es su propio eco (se ignora)
            String o = (l == null || l.isEmpty()) ? "" : l.get(0).trim();
            if (enLlamada && esAsier(o)) interrumpido();
            else { onError(SpeechRecognizer.ERROR_NO_MATCH); return; }
        }
        if (l == null || l.isEmpty() || l.get(0).trim().isEmpty()) { onError(SpeechRecognizer.ERROR_NO_MATCH); return; }
        String oido0 = l.get(0).trim();
        if (mejorParcial.trim().length() > oido0.length() + 3) oido0 = mejorParcial.trim();   // v1.40: si el final llega recortado, vale el parcial más largo
        final String texto = oido0;
        String b = texto.toLowerCase(Locale.ROOT);
        apunta("oido «" + (texto.length() > 40 ? texto.substring(0, 40) + "…" : texto) + "» vol " + Math.round(rmsMax));
        // v1.40 · 13-nov: le llegaba «pero» una y otra vez (un ruido que el reconocedor convierte en palabra) y contestaba en bucle.
        //  Una palabra suelta de relleno, sin un «sí/no» pendiente, no se manda: cuenta como silencio.
        if (accionPendiente == null && esRuido(texto)) { onError(SpeechRecognizer.ERROR_NO_MATCH); return; }
        vacias = 0; fallosTubo = 0;
        if (accionPendiente != null) {
            final JSONObject acc = accionPendiente;
            if (esSi(b)) {
                accionPendiente = null;
                try {
                    JSONObject conf = new JSONObject();
                    conf.put("herramienta", acc.optString("herramienta"));
                    conf.put("argumentos", acc.optJSONObject("argumentos") == null ? new JSONObject() : acc.optJSONObject("argumentos"));
                    conf.put("confirmado", true);
                    cerrarCola("hecho");
                    mandar("(confirmación)", conf);
                } catch (Exception e) { di("No he podido montar la confirmación."); }
                return;
            }
            if (esNo(b)) { accionPendiente = null; cerrarCola("no"); mete("assistant", "Acción cancelada por Asier."); di("Vale, no lo hago."); return; }
            // ni sí ni no: es que me está diciendo otra cosa (una corrección, una pregunta): va al cerebro y el sí sigue esperando en Telegram
            accionPendiente = null;
        }
        if (esAdios(b) || (enLlamada && b.matches("^(cuelga|colgamos|adi[oó]s.*|hasta luego.*|venga,? hasta luego.*)$"))) { fase = REPOSO; try { tts.speak("Vale. Aquí estoy.", TextToSpeech.QUEUE_FLUSH, null, null); } catch (Exception e) { /* nada */ } reposo(null); return; }
        mandar(texto, null);
    }

    /** v1.46 · una frase ya entera de lo que Azkarin está escribiendo: se dice detrás de lo anterior, sin cortar nada. */
    void diTrozo(String frase, int miTurno) {
        if (!vivo || turno != miTurno || turnoCortado == miTurno || !ttsListo) return;
        String t = paraVoz(frase);
        if (t.isEmpty()) return;
        dichasTurno.add(normaliza(t));
        boolean primera = (fase == PENSANDO);
        fase = HABLANDO;
        diciendo = (diciendo + " " + t.toLowerCase(Locale.ROOT)).trim();
        if (diciendo.length() > 4000) diciendo = diciendo.substring(diciendo.length() - 4000);
        estado("Te estoy hablando…");
        try {
            Bundle pv = null;
            if (enLlamada && conTubo && oido != null) {
                pv = new Bundle(); pv.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_VOICE_CALL);
                if (primera) { try { if (rec != null) rec.cancel(); } catch (Exception e) { /* nada */ } recAbierto = false; oido.conectar(null, false); oido.reinicia(); }
                oido.ttsDesde = System.currentTimeMillis(); oido.hablandoTts = true;
            }
            if (primera) { try { audio.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK); } catch (Exception e) { /* nada */ } }
            tts.speak(t, primera ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, pv, "azk_trozo");
        } catch (Exception e) { /* nada */ }
        if (primera && enLlamada && !conTubo) ui.postDelayed(new Runnable() { @Override public void run() { if (vivo && enLlamada && fase == HABLANDO && !recAbierto) abrirMicro(); } }, 700);
    }

    static String normaliza(String t) { return t.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9áéíóúñü]+", " ").trim(); }

    /** v1.46 · las frases ya enteras de un trozo de texto (terminadas en . ! ? … seguidas de espacio); devuelve hasta dónde ha usado. */
    static int frasesEnteras(String s, int desde, java.util.List<String> out) {
        int usado = desde;
        for (int i = desde; i < s.length(); i++) {
            char ch = s.charAt(i);
            if ((ch == '.' || ch == '!' || ch == '?' || ch == '\u2026' || ch == '\n') && i + 1 < s.length() && Character.isWhitespace(s.charAt(i + 1))) {
                String f = s.substring(usado, i + 1).trim();
                if (f.length() > 0) out.add(f);
                usado = i + 1;
            }
        }
        return usado;
    }

    /** v1.46 · lo que trae la respuesta final y no se ha dicho ya a trozos (un aviso, una corrección, el final). */
    String restoSinDecir(String msg) {
        if (dichasTurno.isEmpty()) return msg;
        String t = paraVoz(msg);
        java.util.List<String> fr = new java.util.ArrayList<String>();
        int u = frasesEnteras(t + " ", 0, fr);
        if (u < t.length()) { String cola = t.substring(Math.min(u, t.length())).trim(); if (!cola.isEmpty()) fr.add(cola); }
        java.util.Set<String> ya = new java.util.HashSet<String>(dichasTurno);
        StringBuilder sb = new StringBuilder();
        for (String f : fr) { if (!ya.contains(normaliza(paraVoz(f)))) sb.append(f).append(' '); }
        return sb.toString().trim();
    }

    /** v1.46 · mientras piensa: cada segundo pregunta lo que lleva escrito y dice las frases que ya estén enteras. */
    void pedirTrozos(final String id, final int miTurno) {
        new Thread(new Runnable() { @Override public void run() {
            final int[] usado = new int[20];
            int vueltas = 0;
            while (vivo && enLlamada && turno == miTurno && id.equals(trozosId) && vueltas++ < 220) {
                try { Thread.sleep(900); } catch (InterruptedException e) { return; }
                if (!(vivo && enLlamada && turno == miTurno && id.equals(trozosId))) return;
                JSONObject j = Datos.trozos(CompaneroService.this, id);
                if (j == null) continue;
                org.json.JSONArray seg = j.optJSONArray("segmentos");
                final java.util.List<String> nuevas = new java.util.ArrayList<String>();
                if (seg != null) for (int k = 0; k < seg.length() && k < 20; k++) {
                    String sg = seg.optString(k, "");
                    if (usado[k] > sg.length()) usado[k] = 0;   // ese trozo resultó ser una herramienta: se vació
                    usado[k] = frasesEnteras(sg, usado[k], nuevas);
                }
                if (!nuevas.isEmpty()) ui.post(new Runnable() { @Override public void run() { for (String f : nuevas) diTrozo(f, miTurno); } });
                if (j.optBoolean("fin", false)) return;
            }
        } }).start();
    }

    /** v1.41 · una frase corta mientras piensa (no cambia de fase ni abre el micro). */
    void dePaso(String frase) {
        try {
            Bundle pv = null;
            if (conTubo) { pv = new Bundle(); pv.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_VOICE_CALL); }
            tts.speak(frase, TextToSpeech.QUEUE_FLUSH, pv, "azk_paso");
        } catch (Exception e) { /* nada */ }
    }

    void cerrarCola(final String resultado) {
        resuelto = true;
        if (idActual == null) return;
        final String id = idActual;
        new Thread(new Runnable() { @Override public void run() { Datos.companeroOido(CompaneroService.this, id, resultado); } }).start();
    }

    static boolean esSi(String t) { return t.matches("^(s[ií]|vale|dale|ok|okey|hazlo|m[aá]ndalo|m[aá]ndaselo|env[ií]alo|confirmo|adelante|venga|claro|perfecto)\\b.*"); }
    static boolean esNo(String t) { return t.matches("^(no|cancela|d[eé]jalo|para|espera|todav[ií]a no)\\b.*"); }
    static boolean esAdios(String t) { t = t.trim(); return t.equals("adiós") || t.equals("adios") || t.equals("agur") || t.equals("nada más") || t.equals("nada mas") || t.equals("ya está") || t.equals("ya esta") || t.equals("luego hablamos") || t.equals("cállate") || t.equals("callate"); }

    void mandar(final String texto, final JSONObject conf) {
        fase = PENSANDO;
        estado("Pensando…");
        if (conf == null) mete("user", texto);
        interrumpio = false;
        final int miTurno = ++turno;
        dichasTurno.clear();
        trozosId = enLlamada ? java.util.UUID.randomUUID().toString().replace("-", "").substring(0, 24) : null;
        if (trozosId != null) pedirTrozos(trozosId, miTurno);
        // v1.41 · Asier: «aunque tenga que esperar dos segundos, pero que me vaya contando». En llamada, si tarda, lo dice.
        // v1.48 · Asier, 9-dic: «ya tengo un modelo que va mucho más rápido; podríamos tener una conversación más fluida sin el
        //  "un momento, lo miro"». La llamada vuelve al modelo de casa (servidor 2.7.1530), que contesta en pocos segundos: la frase
        //  ya no salta a los 2,5 s (cortaba el arranque de la respuesta), solo si pasan 8 s sin que haya dicho nada.
        if (enLlamada) {
            ui.postDelayed(new Runnable() { @Override public void run() { if (vivo && enLlamada && fase == PENSANDO && turno == miTurno) dePaso("Un momento, lo miro."); } }, 8000);
            ui.postDelayed(new Runnable() { @Override public void run() { if (vivo && enLlamada && fase == PENSANDO && turno == miTurno) dePaso("Sigo con ello, ya casi está."); } }, 15000);
            ui.postDelayed(new Runnable() { @Override public void run() { if (vivo && enLlamada && fase == PENSANDO && turno == miTurno) dePaso("Me está llevando un poco más, no cuelgues."); } }, 40000);
        }
        new Thread(new Runnable() { @Override public void run() {
            final JSONObject r = Datos.chat(CompaneroService.this, texto, historial, conf);
            ui.post(new Runnable() { @Override public void run() {
                if (!vivo) return;
                if (turno != miTurno) return;   // v1.41 · colgó mientras pensaba: esta respuesta ya no se dice
                if (r == null) {
                    // v1.44 · Asier (20-nov): «me dice que no llega al cerebro». Que quede apuntado por qué, y si es que tarda, que lo diga claro.
                    apunta("cerebro: " + Datos.ultimoErrorChat);
                    if (Datos.ultimoErrorChat.contains("Timeout")) di("Esto me está llevando más de tres minutos. Sigo con ello y te lo dejo escrito en el chat cuando acabe.");
                    else if (Datos.ultimoErrorChat.contains("SocketException") || Datos.ultimoErrorChat.contains("UnknownHost") || Datos.ultimoErrorChat.contains("ConnectException") || Datos.ultimoErrorChat.contains("EOFException")) di("Se me ha cortado la conexión mientras lo miraba. Dímelo otra vez.");   // v1.45
                    else di("No llego al cerebro de Azkarin." + (Datos.ultimoErrorChat.isEmpty() ? "" : " " + Datos.ultimoErrorChat));
                    return;
                }
                String msg = r.optString("mensaje", "");
                if (msg.isEmpty()) msg = r.optString("texto", r.optString("respuesta", ""));
                if (msg.isEmpty() && r.has("error")) msg = "No he podido: " + r.optString("error");
                if (msg.isEmpty()) msg = "Hecho.";
                JSONObject acc = "confirmacion".equals(r.optString("tipo")) ? r.optJSONObject("accion") : null;
                if (acc != null) { accionPendiente = acc; idActual = null; msg = msg.replaceAll("(?is)si te parece bien,? dime «sí».*$", "").trim() + " ¿Lo hago?"; }
                mete("assistant", msg);
                trozosId = null;
                if (turnoCortado == miTurno) return;   // v1.46 · habló encima mientras le contaba: ya está escuchando
                if (!dichasTurno.isEmpty() && acc == null) { String resto = restoSinDecir(msg); apunta("trozos: " + dichasTurno.size() + " dichas, faltan " + resto.length() + " letras"); encolar = true; di(resto); return; }
                di(msg);
            } });
        } }).start();
    }
}
