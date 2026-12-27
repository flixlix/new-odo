import OdoKit
import SwiftUI

/// Finds a street, village or station, or uses where the rider is.
struct PlaceSearch: View {
    /// Identifies the text field, so that a page can scroll it to the top and leave room for the results.
    static let field = "place-search"

    @Environment(OdoModel.self) private var odo
    let near: LatLon?
    var hereLabel = "Where you are"
    /// How many results are showing while the rider types, or nil when they do not.
    var showing: Binding<Int?> = .constant(nil)
    let onPick: (Place) -> Void
    @State private var text = ""
    @State private var found: [Place] = []
    @State private var problem: String?
    @FocusState private var focused: Bool

    var body: some View {
        VStack(spacing: 12) {
            WideButton("Use my location", icon: "location", tone: .quiet, action: locate)
            HStack(spacing: 10) {
                Image(systemName: "magnifyingglass").foregroundStyle(Palette.textMuted)
                TextField("Street, village or station", text: $text)
                    .focused($focused)
                    .submitLabel(.search)
                    .autocorrectionDisabled()
                    .accessibilityLabel("Search for a place or address")
            }
            .field()
            .id(Self.field)
            Problem(message: problem)
            if !found.isEmpty {
                VStack(spacing: 0) {
                    ForEach(found, id: \.self) { place in
                        Button {
                            pick(place)
                        } label: {
                            Label(place.label, systemImage: "mappin")
                                .multilineTextAlignment(.leading)
                                .frame(maxWidth: .infinity, minHeight: 50, alignment: .leading)
                                .contentShape(.rect)
                        }
                        .buttonStyle(.press)
                        if place != found.last { Divider() }
                    }
                }
                .padding(.horizontal, 16)
                .card(radius: 16)
            }
        }
        .task(id: text) { await search() }
        .onChange(of: focused ? found.count : nil) { _, count in showing.wrappedValue = count }
        // A choice or "Cancel" can remove the search before it notices that typing has ended.
        .onDisappear { showing.wrappedValue = nil }
    }

    private func pick(_ place: Place) {
        focused = false
        text = ""
        found = []
        problem = nil
        showing.wrappedValue = nil
        onPick(place)
    }

    private func locate() async {
        do {
            let position = try await Location.current()
            pick(Place(lat: position.lat, lon: position.lon, label: hereLabel))
        } catch {
            problem = error.localizedDescription
        }
    }

    private func search() async {
        let query = text.trimmingCharacters(in: .whitespaces)
        guard query.count > 2 else {
            found = []
            return
        }
        do {
            // Typing cancels this task, so only a pause leads to a search.
            try await Task.sleep(for: .milliseconds(300))
            found = try await odo.client.places(matching: query, near: near)
            problem = found.isEmpty ? "Nothing found. Try the name of the town." : nil
        } catch is CancellationError {
            return
        } catch {
            problem = error.localizedDescription
        }
    }
}

/// The place that was chosen, and the search for another one once that is asked for.
struct PlacePicker: View {
    let place: Place?
    var hereLabel = "Where you are"
    var showing: Binding<Int?> = .constant(nil)
    let onPick: (Place) -> Void
    @State private var changing = false

    var body: some View {
        VStack(spacing: 12) {
            if let place {
                HStack(spacing: 12) {
                    Image(systemName: "mappin.and.ellipse").foregroundStyle(Palette.primary).accessibilityHidden(true)
                    Text(place.label).font(.odo(17, bold: true)).lineLimit(1)
                    Spacer(minLength: 8)
                    Button(changing ? "Cancel" : "Change") { changing.toggle() }
                        .font(.odo(16, bold: true))
                        .foregroundStyle(Palette.primary)
                        .frame(minHeight: 44)
                }
                .padding(.horizontal, 18)
                .frame(minHeight: 58)
                .card(radius: 20)
            }
            if place == nil || changing {
                PlaceSearch(near: place?.position, hereLabel: hereLabel, showing: showing) { place in
                    changing = false
                    onPick(place)
                }
            }
        }
        .animation(.smooth(duration: 0.2), value: changing)
    }
}
