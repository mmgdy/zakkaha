import UIKit
import CoreLocation
import WebKit
import UserNotifications
import AVFoundation

@main
class AppDelegate: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    var window: UIWindow?
    let screen = Screen()
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey:Any]?) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        window = UIWindow(frame: UIScreen.main.bounds)
        window?.rootViewController = screen
        window?.makeKeyAndVisible()
        return true
    }
    func applicationDidEnterBackground(_ application:UIApplication) {screen.companion.pause()}
    func applicationWillEnterForeground(_ application: UIApplication) {
        screen.web?.evaluateJavaScript("window.refreshPlan?.()")
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler completion: @escaping (UNNotificationPresentationOptions)->Void) {
        completion([.banner,.sound,.list])
    }
}

struct Alert: Decodable {
    let at: Double
    let sound: Int
    let title: String
}

// Render once while the app is open. iOS plays the local file at delivery.
class SpokenFile {
    let synth = AVSpeechSynthesizer()
    var writer: AVAudioFile?
    var waiting = false
    var location: URL {
        FileManager.default.urls(for:.libraryDirectory,in:.userDomainMask)[0]
            .appendingPathComponent("Sounds/salawat-male.caf")
    }
    func prepare(_ done: @escaping (Bool)->Void) {
        if FileManager.default.fileExists(atPath:location.path) { done(true); return }
        let male = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix("ar") && $0.gender == .male }
        guard !waiting, let voice = male.first(where:{$0.language=="ar-EG"}) ?? male.first else { done(false); return }
        let phrase = AVSpeechUtterance(string:"صَلِّ عَلَى مُحَمَّد")
        phrase.voice = voice
        let temp = FileManager.default.temporaryDirectory.appendingPathComponent("phrase.caf")
        waiting = true
        let finish: (Bool)->Void = { [weak self] ok in
            DispatchQueue.main.async {
                guard let self = self, self.waiting else { return }
                self.waiting = false
                self.writer = nil
                done(ok)
            }
        }
        DispatchQueue.main.asyncAfter(deadline:.now()+8) { finish(false) }
        synth.write(phrase) { [weak self] buffer in
            guard let self = self, self.waiting, let pcm = buffer as? AVAudioPCMBuffer else { return }
            do {
                if pcm.frameLength == 0 {
                    guard self.writer != nil else { finish(false); return }
                    self.writer = nil
                    try FileManager.default.createDirectory(at:self.location.deletingLastPathComponent(),withIntermediateDirectories:true)
                    try FileManager.default.moveItem(at:temp,to:self.location)
                    finish(true)
                } else {
                    if self.writer == nil {
                        self.writer = try AVAudioFile(forWriting:temp,settings:pcm.format.settings,commonFormat:pcm.format.commonFormat,interleaved:pcm.format.isInterleaved)
                    }
                    try self.writer?.write(from:pcm)
                }
            } catch { finish(false) }
        }
    }
}

class Screen: UIViewController, WKScriptMessageHandler, CLLocationManagerDelegate, WKNavigationDelegate {
    var web: WKWebView!
    let companion = Companion()
    let gps = CLLocationManager()
    let speech = SpokenFile()
    let center = UNUserNotificationCenter.current()
    var pending: Task<Void,Never>?
    var gettingLocation = false
    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        gps.delegate = self
        let config = WKWebViewConfiguration()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.add(self,name:"zk")
        web = WKWebView(frame:.zero,configuration:config)
        web.navigationDelegate = self
        companion.web = web
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        let g = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([web.leadingAnchor.constraint(equalTo:g.leadingAnchor), web.trailingAnchor.constraint(equalTo:g.trailingAnchor), web.topAnchor.constraint(equalTo:g.topAnchor), web.bottomAnchor.constraint(equalTo:g.bottomAnchor)])
        let file = Bundle.main.url(forResource:"index",withExtension:"html")!
        web.loadFileURL(file,allowingReadAccessTo:file.deletingLastPathComponent())
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy)->Void) {
        decisionHandler(action.request.url?.isFileURL == true ? .allow : .cancel)
    }
    func say(_ text:String) {
        web.callAsyncJavaScript("window.nativeStatus(text)", arguments:["text":text], in:nil, in:.page, completionHandler:nil)
    }
    func locationManagerDidChangeAuthorization(_ manager:CLLocationManager) {
        guard gettingLocation else {return}
        switch manager.authorizationStatus {
        case .authorizedAlways,.authorizedWhenInUse: manager.requestLocation()
        case .notDetermined: manager.requestWhenInUseAuthorization()
        default: gettingLocation = false; say("فعّل الموقع من إعدادات الهاتف")
        }
    }
    func locationManager(_ manager:CLLocationManager, didUpdateLocations items:[CLLocation]) {
        gettingLocation = false
        guard let c = items.last?.coordinate else {return}
        web.evaluateJavaScript("nativeLocation(\(c.latitude),\(c.longitude))")
    }
    func locationManager(_ manager:CLLocationManager,didFailWithError error:Error) {
        gettingLocation = false
        say("تعذّر تحديد الموقع. أعد المحاولة.")
    }
    func request(_ obj:[String:Any]) {
        guard let id=obj["id"] as? Int, let path=obj["path"] as? String,
              let url=URL(string:"https://zakkaha.baytzaki.com"+path),
              url.host=="zakkaha.baytzaki.com",path.hasPrefix("/api/"),
              ["/api/hadith","/api/tafsir","/api/verse-times","/api/mentor","/api/payment","/api/notify","/api/dorar-videos"].contains(url.path) else {return}
        var req=URLRequest(url:url,timeoutInterval:40)
        if let body=obj["body"] as? String, !body.isEmpty {
            req.httpMethod="POST"
            req.setValue("application/json",forHTTPHeaderField:"Content-Type")
            req.httpBody=Data(body.utf8)
        }
        URLSession.shared.dataTask(with:req) { [weak self] data,response,error in
            let code=(response as? HTTPURLResponse)?.statusCode ?? 0
            let body=data.flatMap{String(data:$0,encoding:.utf8)} ?? "{}"
            DispatchQueue.main.async {
                self?.web.callAsyncJavaScript("window.nativeResult(id, code, body)",arguments:["id":id,"code":code,"body":body],in:nil,in:.page,completionHandler:nil)
            }
        }.resume()
    }
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage) {
        guard message.frameInfo.isMainFrame,web.url?.isFileURL == true,let obj=message.body as? [String:Any],let type=obj["type"] as? String else {return}
        switch type {
        case "compassStart": companion.startCompass()
        case "compassStop": companion.stopCompass()
        case "listen": companion.listen()
        case "listenStop": companion.stopSpeech()
        case "location": gettingLocation = true; locationManagerDidChangeAuthorization(gps)
        case "api": request(obj)
        case "link":
            guard let value=obj["url"] as? String,let url=URL(string:value),url.scheme=="https",url.host != nil else {return}
            UIApplication.shared.open(url)
        case "test":
            submit([Alert(at:Date().timeIntervalSince1970*1000+20000,sound:obj["voice"] as? Int ?? 1,title:"اختبار زكّاها")],test:true)
        case "schedule":
            guard let list=obj["events"] as? [Any],list.count<=60,let data=try? JSONSerialization.data(withJSONObject:list),let events=try? JSONDecoder().decode([Alert].self,from:data) else {return}
            submit(events,test:false)
        default: break
        }
    }
    func submit(_ events:[Alert],test:Bool) {
        if !test { pending?.cancel() }
        let task = Task { @MainActor in
            do {
                let ids=(0..<60).map{"prayer-\($0)"}
                if events.isEmpty {
                    center.removePendingNotificationRequests(withIdentifiers:ids)
                    say("تم إيقاف التنبيهات");return
                }
                guard try await center.requestAuthorization(options:[.alert,.sound]) else {say("فعّل الإشعارات والصوت من الإعدادات");return}
                var spoken = true
                if events.contains(where:{$0.sound==4}) {
                    spoken = await withCheckedContinuation { continuation in
                        speech.prepare { ok in continuation.resume(returning:ok) }
                    }
                }
                guard !Task.isCancelled else {return}
                for (index,event) in events.enumerated() {
                    guard !Task.isCancelled else {return}
                    let content=UNMutableNotificationContent()
                    content.title=event.title
                    content.body="زكّاها"
                    switch event.sound {
                    case 1...3: content.sound=UNNotificationSound(named:UNNotificationSoundName(rawValue:"a\(event.sound).caf"))
                    case 4 where spoken: content.sound=UNNotificationSound(named:UNNotificationSoundName(rawValue:"salawat-male.caf"))
                    default: content.sound = .default
                    }
                    let delay=test ? 20 : event.at/1000-Date().timeIntervalSince1970
                    if delay<1 { continue }
                    let trigger=UNTimeIntervalNotificationTrigger(timeInterval:delay,repeats:false)
                    try await center.add(UNNotificationRequest(identifier:test ? "test" : ids[index],content:content,trigger:trigger))
                }
                if test {say("اقفل الشاشة الآن. الاختبار بعد ٢٠ ثانية.");return}
                center.removePendingNotificationRequests(withIdentifiers:Array(ids.dropFirst(events.count)))
                let date=Date(timeIntervalSince1970:events.last!.at/1000)
                var msg="تم الحفظ. افتح التطبيق للتجديد قبل "+date.formatted(date:.abbreviated,time:.shortened)
                if !spoken {msg+=". الصوت العربي الرجالي غير متاح، استُخدم صوت النظام."}
                if await center.notificationSettings().soundSetting != .enabled {msg+=". فعّل الصوت من إعدادات الإشعارات."}
                say(msg)
            } catch {say("لم يكتمل حفظ التنبيهات. أعد المحاولة.")}
        }
        if !test {pending=task}
    }
}
