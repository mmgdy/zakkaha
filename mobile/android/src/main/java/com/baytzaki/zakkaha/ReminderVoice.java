package com.baytzaki.zakkaha;

import android.app.AlertDialog;
import android.content.Context;
import android.media.AudioAttributes;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Locale;
import java.util.Set;

final class ReminderVoice {
  static final String KEY="salawatVoice";
  static final String PHRASE="صَلِّ عَلَى مُحَمَّد";
  private static boolean labelledMale(String name){
    String lower=name.toLowerCase(Locale.ROOT);
    return !lower.contains("female") && lower.matches(".*(?<![a-z])(male|shakir|hamed|naayf|tarik|majed|maged|maajed|maajid|omar|رجالي|ذكر|شاكر|طارق|ماجد)(neural)?(?![a-z]).*");
  }
  static ArrayList<Voice> available(TextToSpeech tts){
    ArrayList<Voice> list=new ArrayList<>();
    Set<Voice> voices=tts.getVoices();
    if(voices==null)return list;
    for(Voice v:voices){
      if(!"ar".equals(v.getLocale().getLanguage())||v.isNetworkConnectionRequired())continue;
      if(v.getFeatures()!=null&&v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))continue;
      list.add(v);
    }
    list.sort(Comparator.comparingInt((Voice v)->labelledMale(v.getName())?0:1)
      .thenComparingInt(v->"EG".equals(v.getLocale().getCountry())?0:1)
      .thenComparing(Voice::getName));
    return list;
  }
  static Voice preferred(Context c,ArrayList<Voice> voices){
    String name=Main.prefs(c).getString(KEY,"");
    for(Voice v:voices)if(v.getName().equals(name))return v;
    for(Voice v:voices)if(labelledMale(v.getName()))return v;
    return null;
  }
  static boolean configure(TextToSpeech tts,Voice voice){
    if(voice==null||tts.setVoice(voice)!=TextToSpeech.SUCCESS)return false;
    tts.setSpeechRate(0.9f);
    return true;
  }

  private final Main app;
  private TextToSpeech preview;
  ReminderVoice(Main app){this.app=app;}
  void close(){
    if(preview!=null){preview.stop();preview.shutdown();preview=null;}
  }
  void choose(){
    if(preview!=null)return;
    preview=new TextToSpeech(app,result->app.web.post(()->{
      if(preview==null||app.isDestroyed()||app.isFinishing()){close();return;}
      ArrayList<Voice> list=result==TextToSpeech.SUCCESS?available(preview):new ArrayList<>();
      if(list.isEmpty()){
        app.say("نزّل صوتًا عربيًا من إعدادات تحويل النص إلى كلام في الموبايل، ثم جرّب تاني.");
        close();return;
      }
      preview.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
      int[] selected={list.indexOf(preferred(app,list))};
      String[] labels=new String[list.size()];
      for(int i=0;i<labels.length;i++){
        Voice v=list.get(i);
        labels[i]=(labelledMale(v.getName())?"رجالي · ":"صوت "+(i+1)+" · ")+v.getName();
      }
      AlertDialog dialog=new AlertDialog.Builder(app)
        .setTitle("اختار صوت التذكير واضغط عليه لسماعه")
        .setSingleChoiceItems(labels,selected[0],(d,i)->{
          preview.stop();
          if(configure(preview,list.get(i))&&preview.speak(PHRASE,TextToSpeech.QUEUE_FLUSH,null,"preview")==TextToSpeech.SUCCESS){
            selected[0]=i;
          }else{
            selected[0]=-1;
            android.widget.Toast.makeText(app,"تعذّر تشغيل الصوت",android.widget.Toast.LENGTH_SHORT).show();
          }
          ((AlertDialog)d).getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(selected[0]>=0);
        })
        .setPositiveButton("حفظ الصوت",(d,i)->{
          if(selected[0]<0)return;
          String name=list.get(selected[0]).getName();
          Main.prefs(app).edit().putString(KEY,name).apply();
          app.say("تم حفظ صوت التذكير. جرّب اختبار الـ ٢٠ ثانية.");
        })
        .setNegativeButton("إلغاء",null).create();
      dialog.setOnDismissListener(d->{close();app.checkAlerts();});
      dialog.show();
      dialog.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(selected[0]>=0);
    }));
  }
}
