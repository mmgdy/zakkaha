import UIKit
import CoreLocation
import CoreMotion
import AVFoundation
import Speech
import WebKit

final class Companion: NSObject, CLLocationManagerDelegate {
    weak var web: WKWebView?
    private let location = CLLocationManager()
    private let motion = CMMotionManager()
    private var running = false
    private var lastSample = Date.distantPast
    private var engine: AVAudioEngine?
    private var recognizer: SFSpeechRecognizer?
    private var task: SFSpeechRecognitionTask?
    private var session = UUID()
    private var listening = false

    override init() {
        super.init()
        location.delegate = self
        location.desiredAccuracy = kCLLocationAccuracyBest
        location.headingFilter = kCLHeadingFilterNone
    }
    private func emit(_ key: String, _ value: Any) {
        web?.callAsyncJavaScript("window[key]?.(value)",arguments:["key":key,"value":value],in:nil,in:.page,completionHandler:nil)
    }
    func startCompass() {
        running = true
        locationManagerDidChangeAuthorization(location)
    }
    func stopCompass(_ error: Bool = false) {
        running = false
        location.stopUpdatingHeading()
        location.stopUpdatingLocation()
        motion.stopAccelerometerUpdates()
        if error {emit("zkHeading",["error":true])} else {emit("zkHeading",NSNull())}
    }
    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        guard running else {return}
        switch manager.authorizationStatus {
        case .notDetermined: manager.requestWhenInUseAuthorization()
        case .authorizedAlways,.authorizedWhenInUse:
            guard CLLocationManager.headingAvailable(),motion.isAccelerometerAvailable,
                  manager.accuracyAuthorization == .fullAccuracy else {stopCompass(true);return}
            motion.accelerometerUpdateInterval = 0.1
            motion.startAccelerometerUpdates()
            manager.headingOrientation = .portrait
            manager.startUpdatingLocation()
            manager.startUpdatingHeading()
        default: stopCompass(true)
        }
    }
    func locationManager(_ manager:CLLocationManager,didFailWithError error:Error) {
        if running {stopCompass(true)}
    }
    func locationManager(_ manager:CLLocationManager,didUpdateHeading h:CLHeading) {
        guard running else {return}
        guard let p=manager.location,abs(p.timestamp.timeIntervalSinceNow)<30,
              p.sourceInformation?.isSimulatedBySoftware != true,
              p.horizontalAccuracy>0,p.horizontalAccuracy<=50,
              h.trueHeading>=0,h.headingAccuracy>0,h.headingAccuracy<=3,
              abs(h.timestamp.timeIntervalSinceNow)<0.6,
              web?.window?.windowScene?.interfaceOrientation == .portrait,
              let a=motion.accelerometerData,ProcessInfo.processInfo.systemUptime-a.timestamp<0.5,
              abs(a.acceleration.x)<0.12,abs(a.acceleration.y)<0.12,a.acceleration.z < -0.94
        else {emit("zkHeading",NSNull());return}
        guard h.timestamp.timeIntervalSince(lastSample)>=0.09 else {return}
        lastSample=h.timestamp
        emit("zkHeading",["heading":h.trueHeading,"accuracy":h.headingAccuracy,"radius":p.horizontalAccuracy,
                          "lat":p.coordinate.latitude,"lon":p.coordinate.longitude,"time":h.timestamp.timeIntervalSince1970*1000])
    }
    func stopSpeech(_ result:String? = nil) {
        listening=false
        session=UUID()
        task?.cancel()
        task=nil
        recognizer=nil
        if let voice=engine {
            voice.stop()
            voice.inputNode.removeTap(onBus:0)
            engine=nil
            try? AVAudioSession.sharedInstance().setActive(false,options:.notifyOthersOnDeactivation)
        }
        if let value=result {emit("zkSpeechEnd",value)}
    }
    func listen() {
        stopSpeech()
        let id=session
        listening=true
        SFSpeechRecognizer.requestAuthorization { [weak self] status in
            DispatchQueue.main.async {
                guard let self=self,self.session==id else {return}
                guard status == .authorized else {self.stopSpeech("denied");return}
                AVAudioSession.sharedInstance().requestRecordPermission { [weak self] allowed in
                    DispatchQueue.main.async {
                        guard let self=self,self.session==id else {return}
                        if allowed {self.capture(id)} else {self.stopSpeech("denied")}
                    }
                }
            }
        }
    }
    private func capture(_ id:UUID) {
        guard let speech=["ar-SA","ar-EG","ar-AE"].compactMap({SFSpeechRecognizer(locale:Locale(identifier:$0))}).first(where:{$0.supportsOnDeviceRecognition && $0.isAvailable}) else {
            stopSpeech("unavailable");return
        }
        recognizer=speech
        let request=SFSpeechAudioBufferRecognitionRequest()
        request.requiresOnDeviceRecognition=true
        request.shouldReportPartialResults=true
        let audio=AVAudioSession.sharedInstance()
        do {
            try audio.setCategory(.record,mode:.measurement)
            try audio.setActive(true)
            let mic=AVAudioEngine()
            let node=mic.inputNode
            let format=node.outputFormat(forBus:0)
            guard format.channelCount>0,format.sampleRate>0 else {throw NSError(domain:"Mic",code:1)}
            node.installTap(onBus:0,bufferSize:1024,format:format){buffer,_ in request.append(buffer)}
            engine=mic
            task=speech.recognitionTask(with:request){[weak self] result,error in
                DispatchQueue.main.async {
                    guard let self=self,self.session==id else {return}
                    if let result=result {self.emit("zkSpeech",result.bestTranscription.formattedString)}
                    if result?.isFinal==true || error != nil {self.stopSpeech(error==nil ? "done":"nomatch")}
                }
            }
            mic.prepare()
            try mic.start()
            DispatchQueue.main.asyncAfter(deadline:.now()+45){[weak self] in
                if self?.session==id {self?.stopSpeech("done")}
            }
        } catch {
            try? audio.setActive(false)
            stopSpeech("unavailable")
        }
    }
    func pause(){
        if running {stopCompass()}
        if listening {stopSpeech("done")}
    }
}
