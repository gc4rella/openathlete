import Foundation

/// Combines the instant on-watch rules with the language model coach.
///
/// - Rules (`CueEngine`) run on every sample and speak at once.
/// - Every `coachInterval` seconds, and when the athlete taps "Ask coach",
///   a snapshot is sent to the API and the answer is spoken. If the network is
///   slow or down, the watch just stays quiet.
@MainActor
final class LiveCoach: ObservableObject {
    @Published private(set) var lastCue: Cue?
    @Published private(set) var coachStatus: String?

    /// Off when the athlete has not consented in OpenAthlete settings.
    var useModel: Bool
    var coachInterval: TimeInterval = 4 * 60

    private var engine: CueEngine
    private let zones: [HeartRateZone]
    private let speaker = Speaker()
    private let language: String
    private var recentCues: [String] = []
    private var lastCoachAt: TimeInterval = 0
    private var coachInFlight = false

    init(zones: [HeartRateZone], targetZone: Int?, useModel: Bool) {
        self.zones = zones
        self.engine = CueEngine(zones: zones, targetZone: targetZone)
        self.useModel = useModel
        self.language = Locale.current.language.languageCode?.identifier ?? "en"
    }

    func handle(_ sample: LiveSample, workout: WorkoutManager) {
        if let cue = engine.evaluate(sample) {
            speak(cue)
        }
        if useModel, sample.elapsed - lastCoachAt >= coachInterval, sample.elapsed > 60 {
            askModel(.periodic, workout: workout)
        }
    }

    func askModel(_ trigger: LiveCoachSnapshot.Trigger, workout: WorkoutManager) {
        guard useModel, !coachInFlight else { return }
        coachInFlight = true
        lastCoachAt = workout.elapsed
        let snapshot = makeSnapshot(trigger, workout: workout)

        Task {
            defer { coachInFlight = false }
            do {
                if let message = try await APIClient.shared.cue(for: snapshot) {
                    speak(Cue(kind: .coach, text: message))
                }
                coachStatus = nil
            } catch APIClient.APIError.consentMissing {
                useModel = false
                coachStatus = "Live coaching is off in OpenAthlete settings"
            } catch {
                coachStatus = "Coach offline"
            }
        }
    }

    private func speak(_ cue: Cue) {
        lastCue = cue
        recentCues = Array((recentCues + [cue.text]).suffix(5))
        speaker.say(cue, language: language)
    }

    private func makeSnapshot(_ trigger: LiveCoachSnapshot.Trigger, workout: WorkoutManager) -> LiveCoachSnapshot {
        let currentPace = workout.speed.flatMap { $0 > 0.5 ? 1000 / $0 : nil }
        let averagePace = workout.distance > 100 ? workout.elapsed / (workout.distance / 1000) : nil
        return LiveCoachSnapshot(
            trigger: trigger,
            elapsedSec: workout.elapsed,
            distanceM: workout.distance,
            heartRate: .init(
                current: workout.heartRate,
                average: workout.averageHeartRate,
                zone: workout.heartRate.flatMap { zones.zoneNumber(for: $0) }),
            pace: .init(current: currentPace, average: averagePace),
            powerW: workout.power,
            recentCues: recentCues,
            language: language)
    }
}
