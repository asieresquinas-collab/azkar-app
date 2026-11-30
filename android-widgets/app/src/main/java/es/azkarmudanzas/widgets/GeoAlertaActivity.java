package es.azkarmudanzas.widgets;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Typeface;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.Vibrator;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** v1.47 · LA ALERTA DEL PARTE: pantalla roja, grande y con sonido (también con la tablet bloqueada). Se calla con ENTENDIDO o al minuto. */
public class GeoAlertaActivity extends Activity {
    Ringtone tono;
    Handler h = new Handler(Looper.getMainLooper());

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD);
        int pad = (int) (24 * getResources().getDisplayMetrics().density);
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL); l.setGravity(Gravity.CENTER); l.setPadding(pad, pad, pad, pad); l.setBackgroundColor(Color.parseColor("#C62828"));
        TextView ic = new TextView(this); ic.setText("⚠️"); ic.setTextSize(64); ic.setGravity(Gravity.CENTER); l.addView(ic);
        TextView t = new TextView(this);
        String txt = getIntent() != null ? getIntent().getStringExtra("t") : null;
        t.setText(txt == null ? "No habéis firmado el parte. Firmadlo antes de iros." : txt);
        t.setTextSize(30); t.setTypeface(null, Typeface.BOLD); t.setTextColor(Color.WHITE); t.setGravity(Gravity.CENTER); l.addView(t);
        Button ok = new Button(this); ok.setText("ENTENDIDO"); ok.setTextSize(24); ok.setBackgroundColor(Color.WHITE); ok.setTextColor(Color.parseColor("#C62828"));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT); lp.topMargin = pad;
        l.addView(ok, lp);
        ok.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { calla(); finish(); } });
        setContentView(l);
        try {
            tono = RingtoneManager.getRingtone(this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM));
            if (tono == null) tono = RingtoneManager.getRingtone(this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION));
            if (tono != null) { tono.setStreamType(AudioManager.STREAM_ALARM); tono.play(); }
        } catch (Exception e) { /* sin sonido, queda la pantalla */ }
        try { ((Vibrator) getSystemService(VIBRATOR_SERVICE)).vibrate(new long[]{0, 700, 300, 700, 300, 700}, -1); } catch (Exception e) { /* nada */ }
        h.postDelayed(new Runnable() { @Override public void run() { calla(); } }, 60000);
    }
    void calla() { try { if (tono != null && tono.isPlaying()) tono.stop(); } catch (Exception e) { /* nada */ } }
    @Override protected void onDestroy() { calla(); h.removeCallbacksAndMessages(null); super.onDestroy(); }
}
