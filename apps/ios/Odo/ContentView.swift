import SwiftUI

struct ContentView: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("odo")
                .font(.system(size: 34, weight: .bold))
            Text("iOS shell — Start → Mood → Generate lands next.")
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .padding(24)
        .background(Color(red: 247 / 255, green: 245 / 255, blue: 240 / 255))
    }
}

#Preview {
    ContentView()
}
