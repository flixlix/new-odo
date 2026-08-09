import SwiftUI

struct ContentView: View {
    private let moods = ["Scenic", "Quiet", "Hills", "Easy"]
    @State private var selectedMood = "Scenic"

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("odo")
                .font(.system(size: 34, weight: .bold))
                .foregroundStyle(Color.Odo.ink)

            Text("Start defaults to current location. Pick a Mood, then Generate.")
                .foregroundStyle(Color.Odo.muted)

            Text("Mood")
                .font(.headline)
                .foregroundStyle(Color.Odo.ink)

            HStack(spacing: 8) {
                ForEach(moods, id: \.self) { mood in
                    Button(mood) {
                        selectedMood = mood
                    }
                    .buttonStyle(.bordered)
                    .tint(selectedMood == mood ? Color.Odo.signal : Color.Odo.line)
                }
            }

            Button("Generate") {}
                .buttonStyle(.borderedProminent)
                .tint(Color.Odo.ink)
                .disabled(true)

            Text("Local try-before-account, Preview, library, and Export wire next on macOS/Xcode.")
                .font(.footnote)
                .foregroundStyle(Color.Odo.muted)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .padding(24)
        .background(Color.Odo.paper)
    }
}

#Preview {
    ContentView()
}
