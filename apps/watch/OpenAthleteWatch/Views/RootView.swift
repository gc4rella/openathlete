import SwiftUI

struct RootView: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        NavigationStack {
            if !model.isPaired {
                PairingView()
            } else {
                WorkoutHostView(workout: model.workout)
            }
        }
    }
}

/// Switches between the start screen, the live workout and the summary.
private struct WorkoutHostView: View {
    @EnvironmentObject private var model: AppModel
    @ObservedObject var workout: WorkoutManager

    var body: some View {
        switch workout.state {
        case .idle, .ended:
            StartView(lastDistance: workout.state == .ended ? workout.distance : nil)
        case .running, .paused:
            if let coach = model.coach {
                LiveWorkoutView(workout: workout, coach: coach)
            }
        }
    }
}
