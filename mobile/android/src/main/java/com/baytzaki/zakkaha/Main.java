package com.baytzaki.zakkaha;

import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.location.*;
import android.media.*;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.speech.tts.*;
import android.webkit.*;
import org.json.*;
import java.util.Locale;
import java.net.HttpURLConnection;
import java.net.URL;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class Main extends Activity {
  static java.lang.ref.WeakReference<Main> current=new java.lang.ref.WeakReference<>(null);
  static boolean adhanActive;
  static void alarmState(boolean active){
    adhanActive=active;
    Main main=current.get();
    if(main!=null&&!main.isDestroyed())main.web.evaluateJavascript("window.zkAlarm?.("+active+")",null);
  }
  WebView web;
  Companion companion;
  final ReminderVoice reminderVoice=new ReminderVoice(this);
  final ExecutorService apiPool=Executors.newFixedThreadPool(3);
  void request(int id,String path,String payload){
    if(!path.matches("/api/(recognize|hadith|dorar-videos|tafsir|verse-times|mentor|mentor/voice|masri|payment|notify)([?][^#]*)?"))return;
    apiPool.execute(()->{
      int code=0;
      String result="{}";
      HttpURLConnection http=null;
      try{
        http=(HttpURLConnection)new URL("https://zakkaha.baytzaki.com"+path).openConnection();
        http.setInstanceFollowRedirects(false);
        http.setConnectTimeout(10000);
        http.setReadTimeout(30000);
        if(!payload.isEmpty()){
          http.setRequestMethod("POST");
          http.setRequestProperty("Content-Type","application/json");
          http.setDoOutput(true);
          try(OutputStream out=http.getOutputStream()){out.write(payload.getBytes(StandardCharsets.UTF_8));}
        }
        code=http.getResponseCode();
        InputStream stream=code>=400?http.getErrorStream():http.getInputStream();
        if(stream!=null&&code==200&&http.getContentType()!=null&&http.getContentType().startsWith("audio/")){
          try(InputStream in=stream;ByteArrayOutputStream wav=new ByteArrayOutputStream()){
            byte[] buf=new byte[16384];int count;
            while((count=in.read(buf))!=-1){
              wav.write(buf,0,count);
              if(wav.size()>3000000)throw new IOException("Audio too long");
            }
            result="wav:"+android.util.Base64.encodeToString(wav.toByteArray(),android.util.Base64.NO_WRAP);
          }
        }else if(stream!=null){
          try(BufferedReader reader=new BufferedReader(new InputStreamReader(stream,StandardCharsets.UTF_8))){
            StringBuilder data=new StringBuilder();
            char[] buf=new char[8192];int count;
            while((count=reader.read(buf))!=-1){
              data.append(buf,0,count);
              if(data.length()>2000000)throw new IOException("Response too large");
            }
            result=data.toString();
          }
        }
      }catch(IOException ex){code=0;}
      finally{if(http!=null)http.disconnect();}
      String call="window.nativeResult("+id+","+code+","+JSONObject.quote(result)+")";
      runOnUiThread(()->{if(!isDestroyed())web.evaluateJavascript(call,null);});
    });
  }
  @Override public void onBackPressed(){
    web.evaluateJavascript("window.zkBack ? window.zkBack() : false",handled->{
      if(!"true".equals(handled))moveTaskToBack(true);
    });
  }
  JSONObject deferred;
  LocationListener listener;
  static final String LOCATION=android.Manifest.permission.ACCESS_COARSE_LOCATION;
  static final String NOTIFY="android.permission.POST_NOTIFICATIONS";
  static final int FLAGS=PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT;
  static SharedPreferences prefs(Context c){return c.getSharedPreferences("alarms",0);}
  static boolean exact(Context c){return Build.VERSION.SDK_INT<31 || c.getSystemService(AlarmManager.class).canScheduleExactAlarms();}
  static PendingIntent alarm(Context c,int id,JSONObject event){
    Intent i=new Intent(c,Wake.class).setAction("zk.alarm").putExtra("id",id);
    if(event!=null)i.putExtra("event",event.toString());
    return PendingIntent.getBroadcast(c,id,i,FLAGS);
  }
  static void scheduleNext(Context c) throws JSONException {
    AlarmManager am=c.getSystemService(AlarmManager.class);
    am.cancel(alarm(c,1,null));
    if(!exact(c))return;
    JSONArray list=new JSONArray(prefs(c).getString("events","[]"));
    for(int i=0;i<list.length();i++){
      JSONObject e=list.getJSONObject(i);
      long at=e.getLong("at");
      if(at>System.currentTimeMillis()){
        PendingIntent open=PendingIntent.getActivity(c,0,new Intent(c,Main.class),FLAGS);
        am.setAlarmClock(new AlarmManager.AlarmClockInfo(at,open),alarm(c,1,e));
        return;
      }
    }
  }
  @Override public void onCreate(Bundle b){
    super.onCreate(b);
    web=new WebView(this);
    current=new java.lang.ref.WeakReference<>(this);
    companion=new Companion(this,web);
    web.setOnApplyWindowInsetsListener((v,insets)->{
      v.setPadding(0,insets.getSystemWindowInsetTop(),0,insets.getSystemWindowInsetBottom());return insets;
    });
    setContentView(web);
    web.getSettings().setJavaScriptEnabled(true);
    web.getSettings().setDomStorageEnabled(true);
    web.getSettings().setMediaPlaybackRequiresUserGesture(false);
    web.getSettings().setAllowFileAccess(false);
    web.getSettings().setAllowUniversalAccessFromFileURLs(false);
    web.getSettings().setAllowContentAccess(false);
    web.setWebViewClient(new WebViewClient(){
      @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return true;}
    });
    web.addJavascriptInterface(this,"Zakkaha");
    web.loadUrl("file:///android_asset/index.html");
  }
  void say(String s){web.evaluateJavascript("window.nativeStatus?.("+JSONObject.quote(s)+")",null);}
  void checkAlerts(){
    if(isDestroyed())return;
    NotificationManager manager=getSystemService(NotificationManager.class);
    NotificationChannel channel=manager.getNotificationChannel("salawat");
    boolean enabled=manager.areNotificationsEnabled()&&(channel==null||channel.getImportance()!=NotificationManager.IMPORTANCE_NONE);
    boolean audible=getSystemService(AudioManager.class).getStreamVolume(AudioManager.STREAM_ALARM)>0;
    String name=prefs(this).getString(ReminderVoice.KEY,"");
    web.evaluateJavascript("window.zkAlertCheck?.({notifications:"+enabled+",exact:"+exact(this)+
      ",audible:"+audible+",voice:"+JSONObject.quote(name)+"})",null);
  }
  @JavascriptInterface public void send(String raw){
    runOnUiThread(()->{
      try{handle(new JSONObject(raw));}catch(Exception e){say("تعذر ضبط التنبيه. تحقق من الأذونات.");}
    });
  }
  void handle(JSONObject data) throws Exception {
    String type=data.getString("type");
    if(type.equals("reminderVoice")){reminderVoice.choose();return;}
    if(type.equals("alertCheck")){checkAlerts();return;}
    if(type.equals("notificationSettings")){
      NotificationManager nm=getSystemService(NotificationManager.class);
      NotificationChannel channel=nm.getNotificationChannel("salawat");
      boolean blocked=nm.areNotificationsEnabled()&&channel!=null&&channel.getImportance()==NotificationManager.IMPORTANCE_NONE;
      Intent settings=new Intent(blocked?Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS:Settings.ACTION_APP_NOTIFICATION_SETTINGS)
        .putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName());
      if(blocked)settings.putExtra(Settings.EXTRA_CHANNEL_ID,"salawat");
      startActivity(settings);return;
    }
    if(type.equals("alarmStatus")){alarmState(adhanActive);return;}
    if(type.equals("stopAlarm")){stopService(new Intent(this,Player.class));return;}
    if(type.equals("clipStart")){companion.beginClip(data.getInt("id"));return;}
    if(companion.handle(type))return;
    if(type.equals("api")){
      request(data.getInt("id"),data.getString("path"),data.optString("body"));return;
    }
    if(type.equals("link")){
      Uri uri=Uri.parse(data.getString("url"));
      if("https".equals(uri.getScheme()) && uri.getHost()!=null)
        startActivity(new Intent(Intent.ACTION_VIEW,uri));
      return;
    }
    if(!type.equals("location")&&!type.equals("test")&&!type.equals("schedule"))return;
    if(type.equals("location")){
      if(checkSelfPermission(LOCATION)!=PackageManager.PERMISSION_GRANTED){
        deferred=data;requestPermissions(new String[]{LOCATION},1);return;
      }
      LocationManager lm=getSystemService(LocationManager.class);
      if(!lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)){say("فعّل خدمات الموقع وتحديد الموقع عبر الشبكة.");return;}
      if(listener!=null)lm.removeUpdates(listener);
      listener=new LocationListener(){
        public void onLocationChanged(Location p){
          lm.removeUpdates(this);listener=null;
          web.evaluateJavascript("nativeLocation("+p.getLatitude()+","+p.getLongitude()+")",null);
        }
        public void onProviderEnabled(String s){}
        public void onProviderDisabled(String s){}
        public void onStatusChanged(String s,int i,Bundle b){}
      };
      lm.requestLocationUpdates(LocationManager.NETWORK_PROVIDER,0,0,listener);
      LocationListener current=listener;
      web.postDelayed(()->{if(listener==current){lm.removeUpdates(current);listener=null;say("تعذر تحديد الموقع. أعد المحاولة.");}},30000);
      return;
    }
    JSONArray list=data.optJSONArray("events");
    if(list!=null && list.length()==0){
      prefs(this).edit().remove("events").commit();scheduleNext(this);say("تم إيقاف التنبيهات");return;
    }
    if(Build.VERSION.SDK_INT>=33 && checkSelfPermission(NOTIFY)!=PackageManager.PERMISSION_GRANTED){
      deferred=data;requestPermissions(new String[]{NOTIFY},2);return;
    }
    if(!getSystemService(NotificationManager.class).areNotificationsEnabled()){say("فعّل إشعارات زكّاها من الإعدادات");return;}
    if(!exact(this)){
      deferred=data;say("اسمح بالمنبهات الدقيقة ثم ارجع للتطبيق");
      startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getPackageName())));return;
    }
    if(type.equals("test")){
      long at=System.currentTimeMillis()+20000;
      int sound=data.getInt("voice");
      JSONObject e=new JSONObject().put("title",sound==4?"صلِّ على محمد ﷺ":"اختبار زكّاها").put("sound",sound).put("at",at);
      PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,Main.class),FLAGS);
      getSystemService(AlarmManager.class).setAlarmClock(new AlarmManager.AlarmClockInfo(at,open),alarm(this,2,e));
      say("اقفل الشاشة الآن. الاختبار بعد ٢٠ ثانية.");return;
    }
    if(list==null || list.length()>4100)return;
    if(!prefs(this).edit().putString("events",list.toString()).commit())throw new Exception();
    scheduleNext(this);
    say("تم ضبط التنبيهات حتى "+android.text.format.DateFormat.format("dd/MM/yyyy",list.getJSONObject(list.length()-1).getLong("at")));
  }
  void retry(){JSONObject d=deferred;deferred=null;if(d!=null)send(d.toString());}
  @Override protected void onResume(){
    super.onResume();
    checkAlerts();
    alarmState(adhanActive);
    if(deferred!=null && exact(this))retry();
    else if(deferred==null)web.evaluateJavascript("window.refreshPlan?.()",null);
  }
  @Override public void onRequestPermissionsResult(int code,String[] p,int[] result){
    checkAlerts();
    if(companion.permission(code))return;
    if(result.length>0 && result[0]==PackageManager.PERMISSION_GRANTED)retry();
    else {deferred=null;say("لم يتم منح الإذن. راجع إعدادات التطبيق.");}
  }
  @Override protected void onPause(){companion.pause();super.onPause();}
  @Override protected void onDestroy(){
    reminderVoice.close();
    if(listener!=null)getSystemService(LocationManager.class).removeUpdates(listener);
    apiPool.shutdownNow();web.destroy();super.onDestroy();
  }
  public static class Wake extends BroadcastReceiver {
    @Override public void onReceive(Context c,Intent i){
      try{
        String raw=i.getStringExtra("event");
        if(i.getIntExtra("id",1)==1)scheduleNext(c);
        if(raw==null)return;
        JSONObject e=new JSONObject(raw);
        if(Math.abs(System.currentTimeMillis()-e.getLong("at"))>300000)return;
        int sound=e.getInt("sound");
        String title=e.getString("title");
        if(sound==0)c.getSystemService(NotificationManager.class).notify(12,notice(c,title,false));
        else c.startForegroundService(new Intent(c,Player.class).putExtra("sound",sound).putExtra("title",title));
      }catch(Exception e){android.util.Log.e("Zakkaha","Alarm failed",e);}
    }
  }
  static Notification notice(Context c,String title,boolean audio){return notice(c,title,audio,false);}
  static Notification notice(Context c,String title,boolean audio,boolean salawat){
    String id=salawat?"salawat":audio?"adhan":"reminder";
    NotificationChannel channel=new NotificationChannel(id,salawat?"الصلاة على النبي":audio?"الأذان":"التذكيرات",NotificationManager.IMPORTANCE_HIGH);
    if(audio)channel.setSound(null,null);
    c.getSystemService(NotificationManager.class).createNotificationChannel(channel);
    Notification.Builder b=new Notification.Builder(c,id).setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle(title).setContentText("زكّاها").setCategory(Notification.CATEGORY_ALARM)
      .setVisibility(Notification.VISIBILITY_PUBLIC).setAutoCancel(!audio)
      .setContentIntent(PendingIntent.getActivity(c,0,new Intent(c,Main.class),FLAGS));
    if(audio){
      PendingIntent silence=PendingIntent.getService(c,3,new Intent(c,Player.class).setAction("stop"),FLAGS);
      b.setContentText("اضغط إيقاف لكتم الصوت الحالي").setDeleteIntent(silence)
       .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_pause,"إيقاف الصوت",silence).build());
    }
    return b.build();
  }
  public static class Player extends Service {
    MediaPlayer mp;
    TextToSpeech tts;
    Handler timer=new Handler(Looper.getMainLooper());
    AudioAttributes attrs=new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();
    public IBinder onBind(Intent i){return null;}
    public int onStartCommand(Intent intent,int flags,int id){
      if("stop".equals(intent.getAction())){clear();stopSelf();return START_NOT_STICKY;}
      int sound=intent.getIntExtra("sound",0);
      if(mp!=null||tts!=null){
        if(sound==4)return START_NOT_STICKY;
        clear();
      }
      String title=intent.getStringExtra("title");
      startForeground(11,notice(this,title,true,sound==4));
      alarmState(sound!=4);
      timer.postDelayed(()->stopSelf(),420000);
      if(sound==4){
        tts=new TextToSpeech(this,status->timer.post(()->{
          if(tts==null)return;
          if(status!=TextToSpeech.SUCCESS||!ReminderVoice.configure(tts,ReminderVoice.preferred(this,ReminderVoice.available(tts)))){
            getSystemService(NotificationManager.class).notify(12,notice(this,title+" · اختَر صوت التذكير من زكّاها",false));
            stopSelfResult(id);return;
          }
          tts.setAudioAttributes(attrs);
          tts.setOnUtteranceProgressListener(new UtteranceProgressListener(){
            public void onStart(String s){}
            public void onDone(String s){timer.post(()->{
              if(tts==null)return;
              getSystemService(NotificationManager.class).notify(12,notice(Player.this,title,false,true));
              stopSelfResult(id);
            });}
            public void onError(String s){timer.post(()->{if(tts!=null)fallback();});}
          });
          if(tts.speak(ReminderVoice.PHRASE,TextToSpeech.QUEUE_FLUSH,null,"zk")==TextToSpeech.ERROR)fallback();
        }));
      }else{
        int res=sound==2?R.raw.a2:sound==3?R.raw.a3:R.raw.a1;
        mp=MediaPlayer.create(this,res,attrs,AudioManager.AUDIO_SESSION_ID_GENERATE);
        if(mp==null){fallback();return START_NOT_STICKY;}
        mp.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);
        mp.setOnCompletionListener(p->stopSelfResult(id));
        mp.setOnErrorListener((p,w,x)->{fallback();return true;});
        mp.start();
      }
      return START_NOT_STICKY;
    }
    void fallback(){
      getSystemService(NotificationManager.class).notify(12,notice(this,"تذكير زكّاها",false));stopSelf();
    }
    void clear(){
      alarmState(false);
      timer.removeCallbacksAndMessages(null);
      if(mp!=null){mp.release();mp=null;}
      if(tts!=null){tts.shutdown();tts=null;}
    }
    @Override public void onDestroy(){clear();super.onDestroy();}
  }
}
