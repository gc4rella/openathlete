import SwiftUI

/// Type the 6-digit code shown in OpenAthlete > Settings > Live coaching.
struct PairingView: View {
    @EnvironmentObject private var model: AppModel
    @State private var code = ""
    @State private var isPairing = false
    @State private var error: String?

    var body: some View {
        ScrollView {
            VStack(spacing: 8) {
                Text("Pair with OpenAthlete")
                    .font(.headline)
                Text("In OpenAthlete settings, turn on live coaching and show the pairing code.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                TextField("6-digit code", text: $code)
                if let error {
                    Text(error).font(.footnote).foregroundStyle(.red)
                }
                Button(isPairing ? "Pairing…" : "Pair") {
                    Task { await pair() }
                }
                .disabled(isPairing || code.filter(\.isNumber).count != 6)
            }
        }
    }

    private func pair() async {
        isPairing = true
        defer { isPairing = false }
        do {
            try await model.pair(code: String(code.filter(\.isNumber)))
        } catch {
            self.error = "That code didn't work. Check it hasn't expired."
        }
    }
}
