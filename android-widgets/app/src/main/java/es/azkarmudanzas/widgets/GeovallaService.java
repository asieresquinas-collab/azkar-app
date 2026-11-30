package es.azkarmudanzas.widgets;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.text.InputType;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * v1.47 · LA GEOVALLA (30-nov-2026, backend 2.7.1477, api/geovalla.js).
 *
 * Asier: los partes se firman de golpe al final y los tiempos no se pueden medir; y los chicos pueden no firmar.
 * Este servicio fijo (con su aviso en la barra, que es lo que deja a Android mirar la ubicación con la pantalla
 * apagada) hace SOLO esto, y SOLO en un dispositivo de la empresa dado de alta con un código de Asier:
 *   · con la geovalla ENCENDIDA en el servidor y en JORNADA, pide los servicios de hoy y sus direcciones;
 *   · al entrar en el radio de una dirección manda «llegada»; al salir y no volver en unos minutos, «salida»;
 *   · si se alejan sin haber firmado el parte de ese sitio: alerta grande con sonido ANTES de salir, y otra si salen;
 *   · si la ubicación está apagada o sin permiso, lo dice al servidor (Asier se entera al momento).
 * No guarda ni manda ningún rastro: solo esos eventos. Fuera de jornada, o apagada, suelta el GPS.
 */
public class GeovallaService extends Service implements LocationListener {

    static final String PREF_ON = "geo_on", PREF_ID = "geo_id", PREF_SEC = "geo_secreto", PREF_NOM = "geo_nombre", PREF_EST = "geo_estado", PREF_COLA = "geo_cola";
    static final int ID_AVISO = 51, ID_ALERTA = 52;
    static final long CADA_MS = 3 * 60000L;
    static volatile String ultimoEstado = "";
    static volatile boolean vivo = false;

    Handler ui = new Handler(Looper.getMainLooper());
    LocationManager lm;
    boolean mirando = false;
    JSONObject cfg = null;
    PowerManager.WakeLock despierto;
    String ultimaUbic = "";
    long ultimoLatido = 0;
    BroadcastReceiver proveedores;

    static SharedPreferences p(Context c) { return Datos.prefs(c); }
    static boolean deAlta(Context c) { return !p(c).getString(PREF_ID, "").isEmpty() && !p(c).getString(PREF_SEC, "").isEmpty(); }

    static void encender(Context c) {
        p(c).edit().putBoolean(PREF_ON, true).apply();
        Intent i = new Intent(c, GeovallaService.class);
        try {
            if (Build.VERSION.SDK_INT >= 26) Context.class.getMethod("startForegroundService", Intent.class).invoke(c, i);
            else c.startService(i);
        } catch (Exception e) { try { c.startService(i); } catch (Exception e2) { ultimoEstado = "no ha arrancado: " + e2.getMessage(); } }
    }
    static void apagar(Context c) {
        p(c).edit().putBoolean(PREF_ON, false).apply();
        try { c.stopService(new Intent(c, GeovallaService.class)); } catch (Exception e) { /* nada */ }
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public void onCreate() {
        super.onCreate();
        vivo = true;
        try { startForeground(ID_AVISO, aviso("Control de llegada de la empresa: solo en jornada y solo en las direcciones de los servicios.")); } catch (Exception e) { ultimoEstado = "sin aviso fijo"; }
        lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        proveedores = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { latido(true); } };
        try { registerReceiver(proveedores, new IntentFilter("android.location.PROVIDERS_CHANGED")); } catch (Exception e) { /* nada */ }
        ui.post(vuelta);
    }

    @Override public int onStartCommand(Intent i, int f, int id) {
        if (!p(this).getBoolean(PREF_ON, false) || !deAlta(this)) { stopSelf(); return START_NOT_STICKY; }
        return START_STICKY;
    }

    @Override public void onDestroy() {
        vivo = false;
        ui.removeCallbacksAndMessages(null);
        paraGps();
        try { unregisterReceiver(proveedores); } catch (Exception e) { /* nada */ }
        ultimoEstado = "apagado";
        super.onDestroy();
    }

    // ── el aviso fijo (obligatorio) y la alerta grande ──
    void canal(String id, String nombre, int imp) {
        if (Build.VERSION.SDK_INT < 26) return;
        try {
            Class<?> nc = Class.forName("android.app.NotificationChannel");
            Object ch = nc.getConstructor(String.class, CharSequence.class, int.class).newInstance(id, nombre, imp);
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            NotificationManager.class.getMethod("createNotificationChannel", nc).invoke(nm, ch);
        } catch (Exception e) { /* nada */ }
    }
    Notification aviso(String texto) {
        canal("geovalla", "Control de llegada (empresa)", 2);
        Notification.Builder b = new Notification.Builder(this);
        if (Build.VERSION.SDK_INT >= 26) { try { Notification.Builder.class.getMethod("setChannelId", String.class).invoke(b, "geovalla"); } catch (Exception e) { /* nada */ } }
        int fl = Build.VERSION.SDK_INT >= 23 ? 0x04000000 : 0;
        b.setSmallIcon(R.drawable.azkarin).setContentTitle("Azkar · control de llegada").setContentText(texto).setStyle(new Notification.BigTextStyle().bigText(texto)).setOngoing(true)
         .setContentIntent(PendingIntent.getActivity(this, 51, new Intent(this, MainActivity.class), fl));
        return b.build();
    }
    void estado(String t) {
        ultimoEstado = t;
        try { ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).notify(ID_AVISO, aviso(t)); } catch (Exception e) { /* nada */ }
    }
    /** Alerta GRANDE y con sonido: a pantalla completa (también con la tablet bloqueada) y en la barra. */
    void alerta(String texto) {
        canal("geovalla_alerta", "Avisos del parte (empresa)", 4);
        int fl = Build.VERSION.SDK_INT >= 23 ? 0x04000000 : 0;
        Intent ia = new Intent(this, GeoAlertaActivity.class).putExtra("t", texto).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 52, ia, fl | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b = new Notification.Builder(this);
        if (Build.VERSION.SDK_INT >= 26) { try { Notification.Builder.class.getMethod("setChannelId", String.class).invoke(b, "geovalla_alerta"); } catch (Exception e) { /* nada */ } }
        b.setSmallIcon(R.drawable.azkarin).setContentTitle("⚠️ PARTE SIN FIRMAR").setContentText(texto).setStyle(new Notification.BigTextStyle().bigText(texto))
         .setPriority(Notification.PRIORITY_MAX).setCategory(Notification.CATEGORY_ALARM).setDefaults(Notification.DEFAULT_ALL).setAutoCancel(true)
         .setFullScreenIntent(pi, true).setContentIntent(pi);
        try { ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).notify(ID_ALERTA, b.build()); } catch (Exception e) { /* nada */ }
        try { startActivity(ia); } catch (Exception e) { /* con la tablet bloqueada entra por el aviso a pantalla completa */ }
    }

    // ── cada tres minutos: ¿hay que mirar? ──
    final Runnable vuelta = new Runnable() {
        @Override public void run() {
            if (!vivo) return;
            ui.postDelayed(this, CADA_MS);
            new Thread(new Runnable() { @Override public void run() { refresca(); } }).start();
            mirarSalidas();
        }
    };

    void refresca() {
        try {
            JSONObject b = cred();
            JSONObject r = post("/api/geovalla/hoy", b);
            if (r == null) { enviarCola(); return; }
            if (r.has("alta") && !r.optBoolean("alta", true)) {
                p(this).edit().remove(PREF_ID).remove(PREF_SEC).apply();
                ui.post(new Runnable() { @Override public void run() { estado("Este dispositivo ya no está de alta. Pide un código nuevo a Asier."); paraGps(); stopSelf(); } });
                return;
            }
            cfg = r;
            final boolean mirar = r.optBoolean("encendida") && r.optBoolean("en_jornada") && r.optJSONArray("servicios") != null && r.optJSONArray("servicios").length() > 0;
            ui.post(new Runnable() { @Override public void run() {
                if (mirar) { arrancaGps(); estado("Jornada: mirando la llegada y la salida de " + cfg.optJSONArray("servicios").length() + " servicio(s) de hoy."); }
                else { paraGps(); estado(!cfg.optBoolean("encendida") ? "La geovalla está apagada: no se mira nada." : (!cfg.optBoolean("en_jornada") ? "Fuera de jornada: no se mira la ubicación." : "Hoy no hay servicios: no se mira nada.")); }
            } });
            if (r.optBoolean("encendida")) latido(false);
            enviarCola();
        } catch (Exception e) { ultimoEstado = "sin conexión"; }
    }

    String ubicacionAhora() {
        boolean perm = checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || checkSelfPermission(android.Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        if (!perm) return "sin_permiso";
        try { if (!lm.isProviderEnabled(LocationManager.GPS_PROVIDER) && !lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) return "apagada"; } catch (Exception e) { return "apagada"; }
        return "ok";
    }
    /** El estado de la ubicación al servidor: si cambia, al momento; si no, cada cinco minutos. */
    void latido(final boolean siCambia) {
        final String u = ubicacionAhora();
        if (siCambia && u.equals(ultimaUbic)) return;
        if (!siCambia && u.equals(ultimaUbic) && System.currentTimeMillis() - ultimoLatido < 4 * 60000L) return;
        ultimaUbic = u; ultimoLatido = System.currentTimeMillis();
        new Thread(new Runnable() { @Override public void run() {
            try { JSONObject b = cred(); b.put("ubicacion", u); post("/api/geovalla/estado", b); } catch (Exception e) { /* se repite en la siguiente vuelta */ }
        } }).start();
        if (!"ok".equals(u) && cfg != null && cfg.optBoolean("en_jornada")) estado("⚠️ Ubicación " + ("sin_permiso".equals(u) ? "SIN PERMISO" : "APAGADA") + ": Asier recibe el aviso. Enciéndela.");
    }

    void arrancaGps() {
        if (mirando) return;
        try {
            for (String pr : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER}) {
                try { if (lm.isProviderEnabled(pr)) lm.requestLocationUpdates(pr, 20000L, 10f, this, Looper.getMainLooper()); } catch (Exception e) { /* ese no */ }
            }
            mirando = true;
            try { if (despierto == null) { despierto = ((PowerManager) getSystemService(Context.POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "azkar:geovalla"); despierto.setReferenceCounted(false); } despierto.acquire(10 * 60 * 60 * 1000L); } catch (Exception e) { /* nada */ }
        } catch (Exception e) { ultimoEstado = "sin GPS: " + e.getMessage(); }
    }
    void paraGps() {
        try { lm.removeUpdates(this); } catch (Exception e) { /* nada */ }
        mirando = false;
        try { if (despierto != null && despierto.isHeld()) despierto.release(); } catch (Exception e) { /* nada */ }
    }

    // ── la máquina de estados (igual que la de la página: geovalla-vigia.js) ──
    JSONObject estados() {
        try {
            JSONObject e = new JSONObject(p(this).getString(PREF_EST, "{}"));
            String hoy = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.ROOT).format(new java.util.Date());
            if (!hoy.equals(e.optString("dia"))) { e = new JSONObject(); e.put("dia", hoy); e.put("s", new JSONObject()); }
            return e;
        } catch (Exception x) { return new JSONObject(); }
    }
    void guardaEstados(JSONObject e) { p(this).edit().putString(PREF_EST, e.toString()).apply(); }

    @Override public void onLocationChanged(Location l) {
        if (cfg == null || !cfg.optBoolean("encendida") || !cfg.optBoolean("en_jornada")) return;
        try {
            float acc = l.hasAccuracy() ? l.getAccuracy() : 999f;
            long ts = l.getTime() > 0 ? l.getTime() : System.currentTimeMillis();
            JSONObject E = estados(); JSONObject S = E.optJSONObject("s"); if (S == null) { S = new JSONObject(); E.put("s", S); }
            JSONArray sv = cfg.optJSONArray("servicios");
            for (int i = 0; sv != null && i < sv.length(); i++) {
                JSONObject s = sv.getJSONObject(i); JSONArray st = s.optJSONArray("sitios");
                for (int j = 0; st != null && j < st.length(); j++) {
                    JSONObject x = st.getJSONObject(j);
                    String k = s.optString("ref") + "|" + x.optString("sitio");
                    JSONObject e = S.optJSONObject(k); if (e == null) e = new JSONObject();
                    float[] d = new float[1];
                    Location.distanceBetween(l.getLatitude(), l.getLongitude(), x.optDouble("lat"), x.optDouble("lon"), d);
                    double radio = x.optDouble("radio_m", cfg.optDouble("radio_m", 120));
                    if (!e.optBoolean("dentro")) {
                        if (d[0] <= radio && acc <= Math.max(150, radio)) {
                            e.put("dentro", true); e.remove("fuera"); e.put("previo", false);
                            encola(s.optString("ref"), x.optString("sitio"), "llegada", ts, acc);
                        }
                    } else {
                        if (d[0] <= radio) e.remove("fuera");
                        else if (d[0] > radio + Math.min(acc, 50) && !e.has("fuera")) e.put("fuera", ts);
                        if (!x.optBoolean("firmado") && !e.optBoolean("previo") && d[0] > cfg.optDouble("aviso_previo_m", 80) && acc <= 60) {
                            e.put("previo", true);
                            boolean rec = "recogida".equals(x.optString("sitio"));
                            alerta("Os vais de " + (rec ? "la recogida" : "la entrega") + ": firmad el parte de " + (rec ? "recogida" : "entrega") + ".");
                        }
                    }
                    S.put(k, e);
                }
            }
            guardaEstados(E);
            mirarSalidas();
        } catch (Exception e) { /* una lectura mala no para nada */ }
    }
    void mirarSalidas() {
        if (cfg == null || !cfg.optBoolean("encendida")) return;
        try {
            JSONObject E = estados(); JSONObject S = E.optJSONObject("s"); if (S == null) return;
            long lim = cfg.optLong("salida_min", 8) * 60000L, ahora = System.currentTimeMillis();
            java.util.Iterator<String> it = S.keys();
            boolean cambio = false;
            while (it.hasNext()) {
                String k = it.next(); JSONObject e = S.getJSONObject(k);
                if (!e.optBoolean("dentro") || !e.has("fuera") || ahora - e.optLong("fuera") < lim) continue;
                String[] pz = k.split("\\|");
                encola(pz[0], pz[1], "salida", e.optLong("fuera"), -1);
                e.put("dentro", false); e.remove("fuera"); e.put("previo", false); cambio = true;
            }
            if (cambio) { guardaEstados(E); new Thread(new Runnable() { @Override public void run() { enviarCola(); } }).start(); }
        } catch (Exception e) { /* nada */ }
    }
    @Override public void onStatusChanged(String pr, int s, Bundle b) { }
    @Override public void onProviderEnabled(String pr) { latido(true); }
    @Override public void onProviderDisabled(String pr) { latido(true); }

    // ── la cola: sin red no se pierde nada ──
    synchronized void encola(String ref, String sitio, String tipo, long ts, float acc) {
        try {
            JSONArray c = new JSONArray(p(this).getString(PREF_COLA, "[]"));
            JSONObject o = new JSONObject(); o.put("ref", ref); o.put("sitio", sitio); o.put("tipo", tipo); o.put("ts", ts); if (acc >= 0) o.put("precision", Math.round(acc));
            c.put(o);
            p(this).edit().putString(PREF_COLA, c.toString()).apply();
        } catch (Exception e) { /* nada */ }
        new Thread(new Runnable() { @Override public void run() { enviarCola(); } }).start();
    }
    synchronized void enviarCola() {
        try {
            JSONArray c = new JSONArray(p(this).getString(PREF_COLA, "[]"));
            JSONArray resto = new JSONArray();
            for (int i = 0; i < c.length(); i++) {
                JSONObject o = c.getJSONObject(i);
                if (System.currentTimeMillis() - o.optLong("ts") > 12 * 3600000L) continue;   // más de 12 h: el servidor ya no lo admite
                JSONObject b = cred(); java.util.Iterator<String> it = o.keys(); while (it.hasNext()) { String k = it.next(); b.put(k, o.get(k)); }
                JSONObject r = post("/api/geovalla/evento", b);
                if (r == null) { resto.put(o); continue; }
                final String al = r.optString("alerta", "");
                if (!al.isEmpty()) ui.post(new Runnable() { @Override public void run() { alerta(al); } });
            }
            p(this).edit().putString(PREF_COLA, resto.toString()).apply();
        } catch (Exception e) { /* se reintenta */ }
    }

    // ── red ──
    JSONObject cred() throws Exception {
        JSONObject b = new JSONObject(); b.put("id", p(this).getString(PREF_ID, "")); b.put("secreto", p(this).getString(PREF_SEC, "")); return b;
    }
    static JSONObject post(String ruta, JSONObject cuerpo) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(Datos.BASE + ruta).openConnection();
            c.setConnectTimeout(15000); c.setReadTimeout(30000); c.setDoOutput(true); c.setRequestMethod("POST");
            c.setRequestProperty("Content-Type", "application/json");
            OutputStream o = c.getOutputStream(); o.write(cuerpo.toString().getBytes("UTF-8")); o.close();
            int code = c.getResponseCode();
            InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
            if (in == null) return null;
            java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream(); byte[] buf = new byte[4096]; int n;
            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
            in.close();
            if (code >= 500) return null;
            return new JSONObject(bo.toString("UTF-8"));
        } catch (Exception e) { return null; }
        finally { try { if (c != null) c.disconnect(); } catch (Exception e) { /* nada */ } }
    }

    // ── el apartado de la pantalla principal ──
    static void seccion(final Activity a, LinearLayout raiz, int pad) {
        TextView t = new TextView(a);
        t.setText("📍 CONTROL DE LLEGADA (dispositivo de la empresa)");
        t.setTextSize(20); t.setTypeface(null, Typeface.BOLD); t.setTextColor(Color.parseColor("#1B4F8A")); t.setPadding(0, pad, 0, 0);
        raiz.addView(t);
        TextView ex = new TextView(a);
        ex.setText("SOLO para la tablet o el móvil DE LA EMPRESA, nunca en un móvil personal. Apunta solo la llegada y la salida de las direcciones de los servicios de hoy, y solo en jornada. Si os vais sin firmar el parte, avisa aquí y a Asier.\n\nPara darlo de alta: pide a Asier un código (se lo da Azkarin), pon un nombre y el código.");
        ex.setTextSize(16); ex.setPadding(0, pad / 3, 0, pad / 3);
        raiz.addView(ex);
        final EditText nom = new EditText(a); nom.setHint("Nombre (p. ej. Tablet furgoneta 1)"); raiz.addView(nom);
        final EditText cod = new EditText(a); cod.setHint("Código de 6 cifras"); cod.setInputType(InputType.TYPE_CLASS_NUMBER); raiz.addView(cod);
        final Button alta = new Button(a); alta.setText("DAR DE ALTA Y ENCENDER"); alta.setBackgroundColor(Color.parseColor("#0B3D6B")); alta.setTextColor(Color.WHITE); raiz.addView(alta);
        final Button onoff = new Button(a); raiz.addView(onoff);
        final TextView est = new TextView(a); est.setTextSize(15); est.setPadding(0, pad / 2, 0, pad); raiz.addView(est);
        final Runnable pinta = new Runnable() { @Override public void run() {
            boolean d = deAlta(a), on = p(a).getBoolean(PREF_ON, false);
            nom.setVisibility(d ? View.GONE : View.VISIBLE); cod.setVisibility(d ? View.GONE : View.VISIBLE); alta.setVisibility(d ? View.GONE : View.VISIBLE);
            onoff.setVisibility(d ? View.VISIBLE : View.GONE);
            onoff.setText(on ? "APAGAR EL CONTROL EN ESTE DISPOSITIVO" : "ENCENDER EL CONTROL EN ESTE DISPOSITIVO");
            est.setText(!d ? "No está de alta." : ("De alta como «" + p(a).getString(PREF_NOM, "") + "». " + (on ? "Encendido. " + ultimoEstado : "Apagado en este dispositivo.")));
        } };
        pinta.run();
        alta.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) {
            final String n = nom.getText().toString().trim(), k = cod.getText().toString().trim();
            est.setText("Dando de alta…");
            new Thread(new Runnable() { @Override public void run() {
                JSONObject r = null;
                try { JSONObject b = new JSONObject(); b.put("codigo", k); b.put("nombre", n); b.put("tipo", "apk"); r = post("/api/geovalla/alta", b); } catch (Exception e) { r = null; }
                final JSONObject rr = r;
                a.runOnUiThread(new Runnable() { @Override public void run() {
                    if (rr != null && rr.optBoolean("ok")) {
                        p(a).edit().putString(PREF_ID, rr.optString("id")).putString(PREF_SEC, rr.optString("secreto")).putString(PREF_NOM, rr.optString("nombre")).apply();
                        pidePermisoYEnciende(a); pinta.run();
                    } else est.setText(rr == null ? "Sin conexión. Prueba otra vez." : rr.optString("error", "No ha ido."));
                } });
            } }).start();
        } });
        onoff.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) {
            if (p(a).getBoolean(PREF_ON, false)) apagar(a); else pidePermisoYEnciende(a);
            pinta.run();
        } });
    }
    static void pidePermisoYEnciende(Activity a) {
        if (a.checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            a.requestPermissions(new String[]{ android.Manifest.permission.ACCESS_FINE_LOCATION, android.Manifest.permission.ACCESS_COARSE_LOCATION }, 21);
        }
        // que Android no duerma el servicio (como la llamada de Azkarin, v1.45)
        try {
            PowerManager pm = (PowerManager) a.getSystemService(Context.POWER_SERVICE);
            if (Build.VERSION.SDK_INT >= 23 && !pm.isIgnoringBatteryOptimizations(a.getPackageName()))
                a.startActivity(new Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, android.net.Uri.parse("package:" + a.getPackageName())));
        } catch (Exception e) { /* nada */ }
        encender(a);
    }

    /** Al encender la tablet, si estaba encendido, vuelve solo. */
    public static class Arranque extends BroadcastReceiver {
        @Override public void onReceive(Context c, Intent i) {
            if (p(c).getBoolean(PREF_ON, false) && deAlta(c)) encender(c);
        }
    }
}
