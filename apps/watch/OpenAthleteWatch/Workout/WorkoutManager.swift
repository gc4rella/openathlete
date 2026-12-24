import Foundation
import HealthKit

/// Runs a running workout on the watch with HealthKit and publishes live data.
///
/// The workout is saved to Apple Health when it ends, like any other workout,
/// so it also reaches OpenAthlete through the athlete's usual sync.
@MainActor
final class WorkoutManager: NSObject, ObservableObject {
    enum State { case idle, running, paused, ended }

    @Published private(set) var state: State = .idle
    @Published private(set) var heartRate: Double?
    @Published private(set) var averageHeartRate: Double?
    /// Metres.
    @Published private(set) var distance: Double = 0
    /// Metres per second.
    @Published private(set) var speed: Double?
    @Published private(set) var power: Double?
    @Published private(set) var elapsed: TimeInterval = 0
    @Published private(set) var lastError: String?

    /// Called on every new reading, used by the coach.
    var onSample: ((LiveSample) -> Void)?

    private let healthStore = HKHealthStore()
    private var session: HKWorkoutSession?
    private var builder: HKLiveWorkoutBuilder?
    private var timer: Timer?

    private static let readTypes: Set<HKObjectType> = [
        HKQuantityType(.heartRate),
        HKQuantityType(.distanceWalkingRunning),
        HKQuantityType(.runningSpeed),
        HKQuantityType(.runningPower),
        HKQuantityType(.activeEnergyBurned),
        HKObjectType.workoutType(),
    ]

    private static let shareTypes: Set<HKSampleType> = [
        HKObjectType.workoutType(),
        HKQuantityType(.distanceWalkingRunning),
        HKQuantityType(.activeEnergyBurned),
    ]

    func requestAuthorization() async {
        do {
            try await healthStore.requestAuthorization(toShare: Self.shareTypes, read: Self.readTypes)
        } catch {
            lastError = error.localizedDescription
        }
    }

    func start() async {
        guard state == .idle || state == .ended else { return }
        resetMetrics()

        let configuration = HKWorkoutConfiguration()
        configuration.activityType = .running
        configuration.locationType = .outdoor

        do {
            let session = try HKWorkoutSession(healthStore: healthStore, configuration: configuration)
            let builder = session.associatedWorkoutBuilder()
            builder.dataSource = HKLiveWorkoutDataSource(
                healthStore: healthStore, workoutConfiguration: configuration)
            session.delegate = self
            builder.delegate = self
            self.session = session
            self.builder = builder

            let startDate = Date()
            session.startActivity(with: startDate)
            try await builder.beginCollection(at: startDate)
            state = .running
            startTimer()
        } catch {
            lastError = error.localizedDescription
            state = .idle
        }
    }

    func pause() { session?.pause() }
    func resume() { session?.resume() }

    func end() {
        session?.end()
    }

    // MARK: Private

    private func resetMetrics() {
        heartRate = nil
        averageHeartRate = nil
        distance = 0
        speed = nil
        power = nil
        elapsed = 0
        lastError = nil
    }

    private func startTimer() {
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.tick() }
        }
    }

    private func tick() {
        guard let builder else { return }
        elapsed = builder.elapsedTime
        onSample?(LiveSample(elapsed: elapsed, heartRate: heartRate, distance: distance))
    }

    private func update(from statistics: HKStatistics) {
        switch statistics.quantityType {
        case HKQuantityType(.heartRate):
            let bpm = HKUnit.count().unitDivided(by: .minute())
            heartRate = statistics.mostRecentQuantity()?.doubleValue(for: bpm)
            averageHeartRate = statistics.averageQuantity()?.doubleValue(for: bpm)
        case HKQuantityType(.distanceWalkingRunning):
            distance = statistics.sumQuantity()?.doubleValue(for: .meter()) ?? distance
        case HKQuantityType(.runningSpeed):
            speed = statistics.mostRecentQuantity()?.doubleValue(
                for: .meter().unitDivided(by: .second()))
        case HKQuantityType(.runningPower):
            power = statistics.mostRecentQuantity()?.doubleValue(for: .watt())
        default:
            break
        }
    }

    private func finish(at date: Date) async {
        timer?.invalidate()
        timer = nil
        guard let builder else { return }
        do {
            try await builder.endCollection(at: date)
            _ = try await builder.finishWorkout()
        } catch {
            lastError = error.localizedDescription
        }
        state = .ended
    }
}

extension WorkoutManager: HKWorkoutSessionDelegate {
    nonisolated func workoutSession(
        _ workoutSession: HKWorkoutSession,
        didChangeTo toState: HKWorkoutSessionState,
        from fromState: HKWorkoutSessionState,
        date: Date
    ) {
        Task { @MainActor in
            switch toState {
            case .running: self.state = .running
            case .paused: self.state = .paused
            case .ended: await self.finish(at: date)
            default: break
            }
        }
    }

    nonisolated func workoutSession(_ workoutSession: HKWorkoutSession, didFailWithError error: Error) {
        Task { @MainActor in self.lastError = error.localizedDescription }
    }
}

extension WorkoutManager: HKLiveWorkoutBuilderDelegate {
    nonisolated func workoutBuilderDidCollectEvent(_ workoutBuilder: HKLiveWorkoutBuilder) {}

    nonisolated func workoutBuilder(
        _ workoutBuilder: HKLiveWorkoutBuilder,
        didCollectDataOf collectedTypes: Set<HKSampleType>
    ) {
        let statistics = collectedTypes
            .compactMap { $0 as? HKQuantityType }
            .compactMap { workoutBuilder.statistics(for: $0) }
        Task { @MainActor in
            statistics.forEach { self.update(from: $0) }
        }
    }
}
