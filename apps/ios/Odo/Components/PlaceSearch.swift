import OdoKit
import SwiftUI

/// A place on two lines, because places of the same name only differ in the second one.
private struct PlaceName: View {
    let place: Place

    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(place.name).font(.odo(17, bold: true)).foregroundStyle(Palette.text)
            if !place.area.isEmpty { Text(place.area).font(.odo(14)).foregroundStyle(Palette.textMuted) }
        }
        .lineLimit(1)
        .accessibilityElement(children: .combine)
    }
}

/// Finds a street, village or station, or uses where the rider is.
struct PlaceSearch: View {
    /// Identifies the search, so that a page can scroll it to the top and leave room for the results.
    static let field = "place-search"

    @Environment(OdoModel.self) private var odo
    let near: LatLon?
    var hereLabel = "Where you are"
    /// Whether the rider asked for the search, which then needs the room even before they type.
    var wanted = false
    /// How many results are showing while the search needs the room, or nil when it does not.
    var showing: Binding<Int?> = .constant(nil)
    let onPick: (Place) -> Void
    @State private var text = ""
    @State private var found: [Place] = []
    /// The text that `found` answers, which is older than `text` while the rider types.
    @State private var answered = ""
    @State private var searching = false
    @State private var problem: String?
    @FocusState private var focused: Bool

    var body: some View {
        VStack(spacing: 12) {
            // Who types has made up their mind, and the results need the room.
            if text.isEmpty {
                WideButton("Use my location", icon: "location", tone: .quiet, action: locate)
            }
            HStack(spacing: 10) {
                Image(systemName: "magnifyingglass").foregroundStyle(Palette.textMuted)
                TextField("Street, village or station", text: $text)
                    .focused($focused)
                    .submitLabel(.search)
                    .autocorrectionDisabled()
                    .accessibilityLabel("Search for a place or address")
                    .onSubmit {
                        if answered == text, let best = found.first { pick(best) }
                    }
                if searching { ProgressView() }
            }
            .field()
            Problem(message: problem)
            if !found.isEmpty {
                VStack(spacing: 0) {
                    ForEach(found, id: \.self) { place in
                        Button {
                            pick(place)
                        } label: {
                            HStack(spacing: 12) {
                                Image(systemName: "mappin").foregroundStyle(Palette.primary)
                                PlaceName(place: place)
                            }
                            .padding(.vertical, 8)
                            .frame(maxWidth: .infinity, minHeight: 56, alignment: .leading)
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
        .id(Self.field)
        .task(id: text) { await search() }
        .onChange(of: focused ? found.count : wanted ? 0 : nil, initial: true) { _, count in showing.wrappedValue = count }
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
            problem = nil
            return
        }
        do {
            // Typing cancels this task, so only a pause leads to a search.
            try await Task.sleep(for: .milliseconds(300))
            searching = true
            defer { searching = false }
            found = try await odo.client.places(matching: query, near: near)
            answered = text
            problem = found.isEmpty ? "Nothing found. Try the village or a street nearby." : nil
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
                    PlaceName(place: place).padding(.vertical, 8)
                    Spacer(minLength: 8)
                    Button(changing ? "Cancel" : "Change") { changing.toggle() }
                        .font(.odo(16, bold: true))
                        .foregroundStyle(Palette.primary)
                        .frame(minHeight: 44)
                }
                .padding(.horizontal, 18)
                .frame(minHeight: 60)
                .card(radius: 20)
            }
            if place == nil || changing {
                PlaceSearch(near: place?.position, hereLabel: hereLabel, wanted: place != nil, showing: showing) { place in
                    changing = false
                    onPick(place)
                }
            }
        }
        .animation(.smooth(duration: 0.2), value: changing)
    }
}
