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
    private var chosen: [String: AVSpeechSynthesisVoice] = [:]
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

    /// Voix de femme la plus naturelle installée sur l'iPhone. « Premium » et « améliorée » se téléchargent dans les réglages ;
    /// les voix Siri sont réservées à Apple. Les voix « Eloquence » (Flo, Sandy…), très mécaniques, sont écartées.
    private func bestVoice(_ lang: String) -> AVSpeechSynthesisVoice? {
        let base = String(lang.prefix(2))
        func score(_ v: AVSpeechSynthesisVoice) -> Int {
            var s = v.gender == .female ? 100 : 0
            switch v.quality {
            case .premium: s += 40
            case .enhanced: s += 20
            default: break
            }
            // À qualité égale, l'accent attendu d'abord.
            if v.language == lang { s += 10 }
            return s
        }
        let usable = AVSpeechSynthesisVoice.speechVoices().filter {
            $0.language.hasPrefix(base) && !$0.identifier.contains("eloquence")
                && !$0.identifier.hasPrefix("com.apple.speech.synthesis")
        }
        return usable.max { score($0) < score($1) } ?? AVSpeechSynthesisVoice(language: lang)
    }

    private func label(_ quality: AVSpeechSynthesisVoiceQuality) -> String {
        switch quality {
        case .premium: return "premium"
        case .enhanced: return "enhanced"
        default: return "default"
        }
    }

    /// Choisit la voix et règle l'audio, sans rien jouer. Rappelé à chaque trajet : une voix téléchargée entre-temps est prise.
    @objc func prepare(_ call: CAPPluginCall) {
        let lang = call.getString("lang") ?? "fr-FR"
        DispatchQueue.main.async {
            try? self.configure()
            guard let voice = self.bestVoice(lang) else {
                call.reject("Voix absente : \(lang)")
                return
            }
            self.chosen[lang] = voice
            call.resolve(["name": voice.name, "quality": self.label(voice.quality)])
        }
    }

    @objc func speak(_ call: CAPPluginCall) {
        let text = call.getString("text") ?? ""
        let lang = call.getString("lang") ?? "fr-FR"
        DispatchQueue.main.async {
            guard let voice = self.chosen[lang] ?? self.bestVoice(lang) else {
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
            self.chosen[lang] = voice
            utterance.voice = voice
            // Un peu plus posé que le débit par défaut, comme un passager qui guide.
            utterance.rate = AVSpeechUtteranceDefaultSpeechRate * 0.96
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
