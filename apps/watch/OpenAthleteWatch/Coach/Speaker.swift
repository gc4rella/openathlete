import AVFoundation
import WatchKit

/// Speaks cues aloud (watch speaker or AirPods) and taps the wrist.
@MainActor
final class Speaker {
    private let synthesizer = AVSpeechSynthesizer()

    init() {
        let audio = AVAudioSession.sharedInstance()
        try? audio.setCategory(.playback, mode: .voicePrompt,
                               options: [.duckOthers, .interruptSpokenAudioAndMixWithOthers])
    }

    func say(_ cue: Cue, language: String) {
        WKInterfaceDevice.current().play(haptic(for: cue.kind))
        try? AVAudioSession.sharedInstance().setActive(true)
        let utterance = AVSpeechUtterance(string: cue.text)
        utterance.voice = AVSpeechSynthesisVoice(language: language)
        utterance.rate = AVSpeechUtteranceDefaultSpeechRate
        synthesizer.speak(utterance)
    }

    private func haptic(for kind: Cue.Kind) -> WKHapticType {
        switch kind {
        case .danger: return .failure
        case .slowDown: return .directionDown
        case .speedUp: return .directionUp
        case .split: return .click
        case .coach: return .notification
        }
    }
}
