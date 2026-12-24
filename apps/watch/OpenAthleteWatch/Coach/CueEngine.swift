import Foundation

/// A short message to speak on the wrist, with a haptic.
struct Cue: Equatable {
    enum Kind: Equatable {
        case slowDown, speedUp, danger, split, coach
    }

    let kind: Kind
    let text: String
}

/// One reading of live workout data.
struct LiveSample: Equatable {
    /// Seconds since the workout started (excluding pauses).
    var elapsed: TimeInterval
    var heartRate: Double?
    /// Total distance in metres.
    var distance: Double
}

/// Instant, on-watch coaching rules. They never wait for the network, so they
/// keep working offline and with live coaching turned off.
///
/// Pure value type: feed it samples in order and it returns at most one cue.
struct CueEngine {
    struct Settings: Equatable {
        /// How long heart rate must stay above the target before a cue.
        var aboveFor: TimeInterval = 30
        /// How long heart rate must stay below the target before a cue.
        var belowFor: TimeInterval = 60
        /// No "speed up" cues during the warm-up.
        var warmUp: TimeInterval = 5 * 60
        /// Minimum gap between two heart rate cues.
        var cooldown: TimeInterval = 90
        /// Announce a split every this many metres.
        var splitDistance: Double = 1000
    }

    let zones: [HeartRateZone]
    /// 1-based target zone, or nil for a free run (splits and safety only).
    let targetZone: Int?
    var settings = Settings()

    private(set) var aboveSince: TimeInterval?
    private(set) var belowSince: TimeInterval?
    private(set) var lastHeartRateCueAt: TimeInterval?
    private(set) var lastSplitIndex = 0
    private(set) var lastSplitElapsed: TimeInterval = 0

    init(zones: [HeartRateZone], targetZone: Int?, settings: Settings = Settings()) {
        self.zones = zones.sorted { $0.index < $1.index }
        self.targetZone = targetZone
        self.settings = settings
    }

    private var target: HeartRateZone? {
        guard let targetZone else { return nil }
        return zones.first { $0.number == targetZone }
    }

    /// Top of the athlete's highest zone: anything above it is flagged at once.
    private var dangerThreshold: Double? {
        guard let top = zones.last, zones.count >= 3 else { return nil }
        return top.max
    }

    mutating func evaluate(_ sample: LiveSample) -> Cue? {
        if let split = checkSplit(sample) { return split }
        guard let bpm = sample.heartRate else {
            aboveSince = nil
            belowSince = nil
            return nil
        }
        return checkHeartRate(bpm, at: sample.elapsed)
    }

    private mutating func checkSplit(_ sample: LiveSample) -> Cue? {
        guard settings.splitDistance > 0 else { return nil }
        let index = Int(sample.distance / settings.splitDistance)
        guard index > lastSplitIndex else { return nil }
        let splitTime = (sample.elapsed - lastSplitElapsed) / Double(index - lastSplitIndex)
        lastSplitIndex = index
        lastSplitElapsed = sample.elapsed
        return Cue(kind: .split, text: "Kilometre \(index), \(Self.formatPace(splitTime)).")
    }

    private mutating func checkHeartRate(_ bpm: Double, at t: TimeInterval) -> Cue? {
        let canCue = lastHeartRateCueAt.map { t - $0 >= settings.cooldown } ?? true

        // Safety first: above the top of the highest zone.
        if let danger = dangerThreshold, bpm > danger {
            if canCue {
                lastHeartRateCueAt = t
                return Cue(kind: .danger, text: "Heart rate \(Int(bpm.rounded())) is very high. Slow down.")
            }
            return nil
        }

        guard let target else { return nil }

        if bpm > target.max {
            belowSince = nil
            let since = aboveSince ?? t
            aboveSince = since
            if t - since >= settings.aboveFor, canCue {
                lastHeartRateCueAt = t
                aboveSince = nil
                return Cue(kind: .slowDown, text: "Above zone \(target.number). Ease off a little.")
            }
        } else if bpm < target.min {
            aboveSince = nil
            guard t >= settings.warmUp else { return nil }
            let since = belowSince ?? t
            belowSince = since
            if t - since >= settings.belowFor, canCue {
                lastHeartRateCueAt = t
                belowSince = nil
                return Cue(kind: .speedUp, text: "Below zone \(target.number). Pick it up a little.")
            }
        } else {
            aboveSince = nil
            belowSince = nil
        }
        return nil
    }

    /// "4:45 per kilometre" style text for speech.
    static func formatPace(_ secondsPerKm: TimeInterval) -> String {
        let total = Int(secondsPerKm.rounded())
        let minutes = total / 60
        let seconds = total % 60
        return "\(minutes):\(String(format: "%02d", seconds)) per kilometre"
    }
}
