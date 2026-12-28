package com.baytzaki.zakkaha;

import android.Manifest;
import android.content.*;
import android.content.pm.PackageManager;
import android.hardware.*;
import android.location.*;
import android.os.*;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.speech.*;
import android.view.Surface;
import android.webkit.WebView;
import java.util.ArrayList;
import org.json.*;

final class Companion implements SensorEventListener, LocationListener {
  final Main app;
  final WebView web;
  final LocationManager locations;
  final SensorManager sensors;
  final Handler handler=new Handler(Looper.getMainLooper());
  Location fix;
  SpeechRecognizer voice;
  volatile int clipId;
  volatile boolean finishClip;
  long lastTick;
  boolean running, micPending, compassPending;
  final Runnable endSession=()->finishSpeech("done");

  Companion(Main app,WebView web){
    this.app=app;this.web=web;
    sensors=app.getSystemService(SensorManager.class);
    locations=app.getSystemService(LocationManager.class);
  }
  boolean permitted(String name){return app.checkSelfPermission(name)==PackageManager.PERMISSION_GRANTED;}
  void js(String name,String value){
    if(!app.isDestroyed())web.evaluateJavascript("window."+name+"?.("+value+")",null);
  }
  boolean handle(String type){
    switch(type){
      case "compassStart":
        if(!permitted(Manifest.permission.ACCESS_FINE_LOCATION)){
          compassPending=true;
          app.requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION,Manifest.permission.ACCESS_FINE_LOCATION},11);
        }else startCompass();
        return true;
      case "compassStop": stopCompass();return true;
      case "listen":
        if(Build.VERSION.SDK_INT<31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(app)){
          finishSpeech("unavailable");return true;
        }
        if(!permitted(Manifest.permission.RECORD_AUDIO)){
          micPending=true;
          app.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},12);
        }else startSpeech();
        return true;
      case "listenStop": stopSpeech();return true;
      case "clipCancel": clipId=0;return true;
      case "clipFinish": finishClip=true;return true;
      default:return false;
    }
  }
  boolean permission(int code){
    if(code==13){
      if(clipId!=0){
        if(permitted(Manifest.permission.RECORD_AUDIO))record(clipId);
        else deliver(clipId,"","denied");
      }
      return true;
    }
    if(code==11){
      if(compassPending){
        compassPending=false;
        if(permitted(Manifest.permission.ACCESS_FINE_LOCATION))startCompass();else compassError();
      }
      return true;
    }
    if(code==12){
      if(micPending){
        micPending=false;
        if(permitted(Manifest.permission.RECORD_AUDIO))startSpeech();else finishSpeech("denied");
      }
      return true;
    }
    return false;
  }
  void compassError(){stopCompass();js("zkHeading","{error:true}");}
  void startCompass(){
    stopCompass();
    Sensor sensor=sensors.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
    if(sensor==null){compassError();return;}
    try{
      boolean requested=false;
      for(String provider:new String[]{LocationManager.GPS_PROVIDER,LocationManager.NETWORK_PROVIDER}){
        if(locations.isProviderEnabled(provider)){
          locations.requestLocationUpdates(provider,2000,0,this);
          requested=true;
        }
      }
      if(!requested||!sensors.registerListener(this,sensor,SensorManager.SENSOR_DELAY_UI)){
        compassError();return;
      }
      running=true;
    }catch(RuntimeException e){compassError();}
  }
  void stopCompass(){
    running=false;compassPending=false;fix=null;
    sensors.unregisterListener(this);
    try{locations.removeUpdates(this);}catch(SecurityException ignored){}
    js("zkHeading","null");
  }
  @Override public void onLocationChanged(Location next){
    if(!running)return;
    if(next.isFromMockProvider()||!next.hasAccuracy()||next.getAccuracy()>50){
      if(fix!=null && SystemClock.elapsedRealtimeNanos()-fix.getElapsedRealtimeNanos()<15000000000L)return;
      fix=null;js("zkHeading","null");return;
    }
    fix=next;
  }
  @Override public void onProviderEnabled(String provider){}
  @Override public void onProviderDisabled(String provider){fix=null;js("zkHeading","null");}
  @Override public void onStatusChanged(String provider,int status,Bundle extras){}
  @Override public void onAccuracyChanged(Sensor sensor,int accuracy){
    if(accuracy!=SensorManager.SENSOR_STATUS_ACCURACY_HIGH)js("zkHeading","null");
  }
  @Override public void onSensorChanged(SensorEvent e){
    if(!running)return;
    if(e.timestamp-lastTick<90000000L)return;
    lastTick=e.timestamp;
    long now=SystemClock.elapsedRealtimeNanos();
    if(fix==null||now-fix.getElapsedRealtimeNanos()>30000000000L||now-e.timestamp>500000000L||
       app.getWindowManager().getDefaultDisplay().getRotation()!=Surface.ROTATION_0||
       e.accuracy!=SensorManager.SENSOR_STATUS_ACCURACY_HIGH||e.values.length<5||!(e.values[4]>0)){
      js("zkHeading","null");return;
    }
    float[] rotation=new float[9];
    SensorManager.getRotationMatrixFromVector(rotation,e.values);
    if(rotation[8]<0.985){js("zkHeading","null");return;}
    double heading=Math.toDegrees(SensorManager.getOrientation(rotation,new float[3])[0]);
    GeomagneticField field=new GeomagneticField((float)fix.getLatitude(),(float)fix.getLongitude(),(float)fix.getAltitude(),System.currentTimeMillis());
    double north=(heading+field.getDeclination()+360)%360;
    try{
      JSONObject result=new JSONObject().put("heading",north).put("accuracy",Math.toDegrees(e.values[4]))
        .put("lat",fix.getLatitude()).put("lon",fix.getLongitude()).put("radius",fix.getAccuracy())
        .put("time",System.currentTimeMillis()-(now-e.timestamp)/1000000);
      js("zkHeading",result.toString());
    }catch(JSONException ex){js("zkHeading","null");}
  }
  void stopSpeech(){
    micPending=false;
    handler.removeCallbacks(endSession);
    if(voice!=null){
      SpeechRecognizer previous=voice;voice=null;
      previous.cancel();previous.destroy();
    }
  }
  void finishSpeech(String reason){stopSpeech();js("zkSpeechEnd",JSONObject.quote(reason));}
  void startSpeech(){
    stopSpeech();
    if(Build.VERSION.SDK_INT<31){finishSpeech("unavailable");return;}
    try{
      SpeechRecognizer current=SpeechRecognizer.createOnDeviceSpeechRecognizer(app);
      voice=current;
      current.setRecognitionListener(new RecognitionListener(){
        public void onReadyForSpeech(Bundle b){}
        public void onBeginningOfSpeech(){}
        public void onRmsChanged(float value){}
        public void onBufferReceived(byte[] b){}
        public void onEndOfSpeech(){}
        public void onEvent(int event,Bundle b){}
        public void onError(int code){
          if(voice!=current)return;
          finishSpeech(code==SpeechRecognizer.ERROR_NO_MATCH||code==SpeechRecognizer.ERROR_SPEECH_TIMEOUT?"nomatch":"unavailable");
        }
        void publish(Bundle b){
          if(voice!=current)return;
          ArrayList<String> items=b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
          if(items!=null&&!items.isEmpty())js("zkSpeech",JSONObject.quote(items.get(0)));
        }
        public void onResults(Bundle b){publish(b);if(voice==current)finishSpeech("done");}
        public void onPartialResults(Bundle b){publish(b);}
      });
      Intent intent=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE,"ar-SA")
        .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS,true)
        .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true);
      current.startListening(intent);
      handler.postDelayed(endSession,45000);
    }catch(RuntimeException e){finishSpeech("unavailable");}
  }
  void beginClip(int id){
    stopSpeech();
    clipId=id;finishClip=false;
    if(permitted(Manifest.permission.RECORD_AUDIO))record(id);
    else app.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},13);
  }
  void deliver(int id,String pcm,String error){
    if(clipId!=id)return;
    clipId=0;
    js("zkClip",id+","+JSONObject.quote(pcm)+","+JSONObject.quote(error));
  }
  void record(int id){
    new Thread(()->{
      AudioRecord recorder=null;
      try{
        int channel=AudioFormat.CHANNEL_IN_MONO,format=AudioFormat.ENCODING_PCM_16BIT;
        int size=AudioRecord.getMinBufferSize(16000,channel,format);
        recorder=new AudioRecord(MediaRecorder.AudioSource.MIC,16000,channel,format,Math.max(8192,size*2));
        recorder.startRecording();
        if(recorder.getRecordingState()!=AudioRecord.RECORDSTATE_RECORDING)throw new IllegalStateException();
        byte[] pcm=new byte[480000];int n=0;
        while(clipId==id&&!finishClip&&n<pcm.length){
          int read=recorder.read(pcm,n,Math.min(3200,pcm.length-n));
          if(read<=0)throw new IllegalStateException();
          n+=read;
        }
        if(clipId!=id)return;
        String data=android.util.Base64.encodeToString(pcm,0,n,android.util.Base64.NO_WRAP);
        handler.post(()->deliver(id,data,data.length()<85336?"short":""));
      }catch(Exception ex){handler.post(()->deliver(id,"","mic"));}
      finally{if(recorder!=null)recorder.release();}
    },"recitation").start();
  }
  void pause(){
    if(clipId!=0&&permitted(Manifest.permission.RECORD_AUDIO))deliver(clipId,"","mic");
    if(running)stopCompass();
    if(voice!=null)finishSpeech("done");
  }
}
