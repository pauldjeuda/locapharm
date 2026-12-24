import AVFoundation
import Capacitor

/// Voix du guidage. Le plugin générique laisse iOS choisir la session audio : selon les cas, muette en mode silencieux et
/// toujours arrêtée écran verrouillé. Ici, session « lecture » réglée pour des consignes de navigation : audible en mode
/// silencieux, musique baissée le temps de parler, puis rendue.
@objc(GuidanceVoicePlugin)
public class GuidanceVoicePlugin: CAPPlugin, CAPBridgedPlugin, AVSpeechSynthesizerDelegate {
    public let identifier = "GuidanceVoicePlugin"
    public let jsName = "GuidanceVoice"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "prepare", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "speak", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]

    private let synthesizer = AVSpeechSynthesizer()
    private var pending: [ObjectIdentifier: CAPPluginCall] = [:]

    override public func load() {
        synthesizer.delegate = self
    }

    private func configure() throws {
        try AVAudioSession.sharedInstance().setCategory(
            .playback,
            mode: .voicePrompt,
            options: [.duckOthers, .interruptSpokenAudioAndMixWithOthers]
        )
    }

    /// Charge la voix et règle l'audio, sans rien jouer.
    @objc func prepare(_ call: CAPPluginCall) {
        let lang = call.getString("lang") ?? "fr-FR"
        DispatchQueue.main.async {
            try? self.configure()
            _ = AVSpeechSynthesisVoice(language: lang)
            call.resolve()
        }
    }

    @objc func speak(_ call: CAPPluginCall) {
        let text = call.getString("text") ?? ""
        let lang = call.getString("lang") ?? "fr-FR"
        DispatchQueue.main.async {
            guard let voice = AVSpeechSynthesisVoice(language: lang) else {
                call.reject("Voix absente : \(lang)")
                return
            }
            // Une nouvelle consigne remplace celle en cours.
            if self.synthesizer.isSpeaking { self.synthesizer.stopSpeaking(at: .immediate) }
            do {
                try self.configure()
                try AVAudioSession.sharedInstance().setActive(true)
            } catch {
                call.reject(error.localizedDescription)
                return
            }
            let utterance = AVSpeechUtterance(string: text)
            utterance.voice = voice
            // Le haut-parleur ou le Bluetooth de la voiture se réveille : sans cette pause, le premier mot est mangé.
            utterance.preUtteranceDelay = 0.2
            self.pending[ObjectIdentifier(utterance)] = call
            self.synthesizer.speak(utterance)
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.synthesizer.stopSpeaking(at: .immediate)
            call.resolve()
        }
    }

    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        finished(utterance)
    }

    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        finished(utterance)
    }

    private func finished(_ utterance: AVSpeechUtterance) {
        let id = ObjectIdentifier(utterance)
        DispatchQueue.main.async {
            self.pending.removeValue(forKey: id)?.resolve()
            // Rend la musique à son volume, sauf si une autre consigne a déjà commencé.
            if self.pending.isEmpty {
                try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
            }
        }
    }
}
