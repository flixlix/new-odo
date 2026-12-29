import MapLibre
import OdoKit
import QuartzCore
import SwiftUI

/// One line of a route. Later lines lie on top of earlier ones.
struct MapLine: Equatable {
    var track: [TrackPoint]
    var color: Color
    var width: Double
    var opacity = 1.0
    /// Ends exactly where the track does, and lies on top of all lines with round ends.
    var flat = false
}

nonisolated struct MapMarker: Equatable, Identifiable {
    enum Kind { case home, start, stop, climb, rider, cursor }

    var id: String
    var kind: Kind
    var position: LatLon
    var label = ""
    /// How far it sits from its position, in points.
    var offset = CGVector.zero
}

private nonisolated extension MapMarker.Kind {
    /// How wide a space names keep clear of around it, in points. Climbs and the cursor come and go.
    var room: Double? {
        switch self {
        case .home: 38
        case .start: 18
        case .stop: 22
        case .rider: 26
        case .climb, .cursor: nil
        }
    }
}

/// The odo map with routes and markers on it.
struct RouteMap: UIViewRepresentable {
    var lines: [MapLine]
    var markers: [MapMarker]
    /// The part of the world to show. The camera moves there whenever this changes.
    var frame: [TrackPoint]?
    var center: LatLon
    var padding = UIEdgeInsets(top: 36, left: 36, bottom: 36, right: 36)
    /// Keeps this place in the middle, close enough to see the next turn.
    var follow: LatLon?
    /// Rides along with the cursor, closer than the whole of this track.
    var chase: [TrackPoint]?
    /// Pales everything but the route and the names, so that colours on the route stand out.
    var faded = false
    /// How far the button with the map's sources sits from the bottom left, where the top is taken.
    var sourcesAboveBottom: CGFloat?

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> OdoMapView {
        let style = Bundle.main.url(forResource: "map-style", withExtension: "json")
        let map = OdoMapView(frame: .zero, styleURL: style)
        map.delegate = context.coordinator
        map.setCenter(center.coordinate, zoomLevel: 11, animated: false)
        map.logoView.isHidden = true
        map.compassView.isHidden = true
        map.attributionButtonPosition = sourcesAboveBottom == nil ? .topLeft : .bottomLeft
        map.isRotateEnabled = false
        map.isPitchEnabled = false
        map.tintColor = UIColor(Palette.primary)
        map.backgroundColor = UIColor(Palette.mapLand)
        let coordinator = context.coordinator
        map.onResize = { [weak coordinator, weak map] in
            if let map { coordinator?.moveCamera(map, animated: false) }
        }
        return map
    }

    func updateUIView(_ map: OdoMapView, context: Context) {
        context.coordinator.update(map, to: self)
    }

    static func dismantleUIView(_ map: OdoMapView, coordinator: Coordinator) {
        map.delegate = nil
        coordinator.halt()
    }

    final class Coordinator: NSObject, @MainActor MLNMapViewDelegate {
        private static let rider = "rider"
        /// Points between the middles of two marks below which one hides the other.
        private static let clear = 19.0

        private var shown: RouteMap?
        private var annotations: [String: MarkerAnnotation] = [:]
        private var order: [String] = []
        private var routes: MLNShapeSource?
        private var marks: MLNShapeSource?
        private var fade: MLNBackgroundStyleLayer?
        private var glide: Glide?
        private var link: CADisplayLink?
        private var fixed: CFTimeInterval = 0

        func update(_ map: OdoMapView, to next: RouteMap) {
            let before = shown
            shown = next
            if let height = next.sourcesAboveBottom, before?.sourcesAboveBottom != height {
                map.attributionButtonMargins = CGPoint(x: 16, y: height)
            }
            if before?.lines != next.lines { draw() }
            let rider = annotations[Self.rider]?.coordinate
            if before?.markers != next.markers { place(next.markers, on: map) }
            if before?.faded != next.faded { pale() }
            if next.chase != nil {
                chase(map)
            } else if let follow = next.follow, let last = before?.follow, let rider, before?.padding == next.padding,
                !UIAccessibility.isReduceMotionEnabled {
                if follow != last { ride(map, from: rider, to: follow.coordinate) }
            } else if before?.frame != next.frame || before?.padding != next.padding || before?.follow != next.follow
                || before?.chase != nil {
                moveCamera(map, animated: before != nil && !UIAccessibility.isReduceMotionEnabled)
            }
        }

        /// The rider and the map move as one, at an even pace, for as long as it takes until the next position.
        private func ride(_ map: OdoMapView, from rider: CLLocationCoordinate2D, to goal: CLLocationCoordinate2D) {
            let now = CACurrentMediaTime()
            glide = Glide(
                map: map, began: now, duration: min(max(now - fixed, 0.25), 1.2),
                rider: rider, center: map.centerCoordinate, zoom: map.zoomLevel, goal: goal
            )
            fixed = now
            // Placed at the goal just now, but it has yet to get there.
            annotations[Self.rider]?.coordinate = rider
            guard link == nil else { return }
            let link = CADisplayLink(target: self, selector: #selector(step))
            link.add(to: .main, forMode: .common)
            self.link = link
        }

        @objc private func step(_ link: CADisplayLink) {
            guard let glide, let map = glide.map else { return halt() }
            let share = min(1, max(0, (link.timestamp - glide.began) / glide.duration))
            annotations[Self.rider]?.coordinate = glide.rider.toward(glide.goal, share)
            // A finger on the map looks around, until the next position brings the map back.
            if map.gestureRecognizers?.contains(where: { $0.state == .began || $0.state == .changed }) == true {
                self.glide?.held = true
            }
            if self.glide?.held == false {
                map.setCenter(
                    glide.center.toward(glide.goal, share),
                    zoomLevel: glide.zoom + (max(glide.zoom, 15.5) - glide.zoom) * share,
                    animated: false
                )
            }
            if share == 1 { halt() }
        }

        /// A display link keeps its target alive, so it has to end with the map.
        func halt() {
            link?.invalidate()
            (link, glide) = (nil, nil)
        }

        func moveCamera(_ map: OdoMapView, animated: Bool) {
            guard let shown, map.bounds.width > 0 else { return }
            if let follow = shown.follow {
                map.setCenter(follow.coordinate, zoomLevel: max(map.zoomLevel, 15.5), animated: animated)
                return
            }
            guard shown.chase == nil, let track = shown.frame, track.count > 1 else { return }
            map.setVisibleCoordinateBounds(bounds(of: track), edgePadding: shown.padding, animated: animated, completionHandler: nil)
        }

        /// Comes a little closer to where it should be with every step of the cursor, which makes for a calm ride.
        private func chase(_ map: OdoMapView) {
            guard map.bounds.width > 0, let shown, let track = shown.chase, track.count > 1,
                let cursor = shown.markers.first(where: { $0.kind == .cursor })?.position
            else { return }
            let whole = map.cameraThatFitsCoordinateBounds(bounds(of: track), edgePadding: shown.padding)
            let zoom = MLNZoomLevelForAltitude(whole.altitude, 0, cursor.lat, map.bounds.size) + log2(2.2)
            let pace = 0.08
            let center = map.centerCoordinate
            map.setCenter(
                CLLocationCoordinate2D(
                    latitude: center.latitude + (cursor.lat - center.latitude) * pace,
                    longitude: center.longitude + (cursor.lon - center.longitude) * pace
                ),
                zoomLevel: map.zoomLevel + (zoom - map.zoomLevel) * pace,
                animated: false
            )
        }

        private func bounds(of track: [TrackPoint]) -> MLNCoordinateBounds {
            let lats = track.map(\.lat)
            let lons = track.map(\.lon)
            return MLNCoordinateBounds(
                sw: CLLocationCoordinate2D(latitude: lats.min() ?? 0, longitude: lons.min() ?? 0),
                ne: CLLocationCoordinate2D(latitude: lats.max() ?? 0, longitude: lons.max() ?? 0)
            )
        }

        private func draw() {
            guard let lines = shown?.lines, let routes else { return }
            routes.shape = MLNShapeCollectionFeature(shapes: lines.filter { $0.track.count > 1 }.map { line in
                let points = line.track.map(\.position.coordinate)
                let feature = MLNPolylineFeature(coordinates: points, count: UInt(points.count))
                feature.attributes = [
                    "color": line.color.css, "width": line.width, "opacity": line.opacity, "flat": line.flat ? 1 : 0,
                ]
                return feature
            })
        }

        private func pale() {
            fade?.backgroundOpacity = NSExpression(forConstantValue: shown?.faded == true ? 0.3 : 0)
        }

        private func place(_ markers: [MapMarker], on map: MLNMapView) {
            let wanted = Set(markers.map(\.id))
            for (id, annotation) in annotations where !wanted.contains(id) {
                map.removeAnnotation(annotation)
                annotations[id] = nil
            }
            for marker in markers {
                if let annotation = annotations[marker.id] {
                    annotation.coordinate = marker.position.coordinate
                } else {
                    let annotation = MarkerAnnotation(marker)
                    annotations[marker.id] = annotation
                    map.addAnnotation(annotation)
                }
            }
            order = markers.map(\.id)
            declutter(map)
            keepClear()
        }

        /// Tells the map where the marks are, so that names of places step aside for them.
        private func keepClear() {
            guard let markers = shown?.markers, let marks else { return }
            marks.shape = MLNShapeCollectionFeature(shapes: markers.compactMap { marker in
                guard let size = marker.kind.room else { return nil }
                let feature = MLNPointFeature()
                feature.coordinate = marker.position.coordinate
                feature.attributes = ["size": size]
                return feature
            })
        }

        /// Leaves out the numbers of climbs that would lie on another mark. Those that come first stay.
        private func declutter(_ map: MLNMapView) {
            let marks = order.compactMap { annotations[$0] }
            var placed = marks.filter { $0.marker.kind != .climb }.map { map.convert($0.coordinate, toPointTo: map) }
            for mark in marks where mark.marker.kind == .climb {
                let point = map.convert(mark.coordinate, toPointTo: map)
                let place = CGPoint(x: point.x + mark.marker.offset.dx, y: point.y + mark.marker.offset.dy)
                let free = placed.allSatisfy { hypot($0.x - place.x, $0.y - place.y) >= Self.clear }
                map.view(for: mark)?.alpha = free ? 1 : 0
                if free { placed.append(place) }
            }
        }

        // MARK: MLNMapViewDelegate

        func mapView(_ mapView: MLNMapView, didFinishLoading style: MLNStyle) {
            let fade = MLNBackgroundStyleLayer(identifier: "odo-fade")
            fade.backgroundColor = NSExpression(forConstantValue: UIColor(Palette.background))
            if let labels = style.layers.first(where: { $0 is MLNSymbolStyleLayer }) {
                style.insertLayer(fade, below: labels)
            } else {
                style.addLayer(fade)
            }
            let routes = MLNShapeSource(identifier: "odo-routes", shape: nil, options: nil)
            style.addSource(routes)
            let marks = MLNShapeSource(identifier: "odo-marks", shape: nil, options: nil)
            style.addSource(marks)
            // Names of roads lie under the route, as they would run along it. All others lie over it.
            for line in [layer("odo-route", routes, flat: false), layer("odo-paint", routes, flat: true)] {
                if let names = style.layer(withIdentifier: "peak") {
                    style.insertLayer(line, below: names)
                } else {
                    style.addLayer(line)
                }
            }
            let along = room("odo-route-room", routes, size: NSExpression(forConstantValue: 9))
            along.predicate = NSPredicate(format: "flat == 0")
            along.symbolPlacement = NSExpression(forConstantValue: "line")
            along.symbolSpacing = NSExpression(forConstantValue: 16)
            style.addLayer(along)
            style.addLayer(room("odo-marks-room", marks, size: NSExpression(forKeyPath: "size")))
            (self.fade, self.routes, self.marks) = (fade, routes, marks)
            pale()
            draw()
            keepClear()
        }

        /// Letters that nobody sees. The map places them first, so that names of places step aside for them.
        private func room(_ id: String, _ source: MLNSource, size: NSExpression) -> MLNSymbolStyleLayer {
            let layer = MLNSymbolStyleLayer(identifier: id, source: source)
            layer.text = NSExpression(forConstantValue: "O")
            layer.textFontNames = NSExpression(forConstantValue: ["Noto Sans Regular"])
            layer.textFontSize = size
            layer.textPadding = NSExpression(forConstantValue: 1)
            layer.textAllowsOverlap = NSExpression(forConstantValue: true)
            layer.textOpacity = NSExpression(forConstantValue: 0)
            return layer
        }

        private func layer(_ id: String, _ source: MLNSource, flat: Bool) -> MLNLineStyleLayer {
            let layer = MLNLineStyleLayer(identifier: id, source: source)
            layer.predicate = NSPredicate(format: "flat == %d", flat ? 1 : 0)
            layer.lineColor = NSExpression(mglJSONObject: ["to-color", ["get", "color"]])
            layer.lineWidth = NSExpression(forKeyPath: "width")
            layer.lineOpacity = NSExpression(forKeyPath: "opacity")
            layer.lineCap = NSExpression(forConstantValue: flat ? "butt" : "round")
            layer.lineJoin = NSExpression(forConstantValue: "round")
            return layer
        }

        func mapView(_ mapView: MLNMapView, viewFor annotation: any MLNAnnotation) -> MLNAnnotationView? {
            guard let annotation = annotation as? MarkerAnnotation else { return nil }
            return MarkerView(annotation.marker)
        }

        func mapView(_ mapView: MLNMapView, didAdd annotationViews: [MLNAnnotationView]) { declutter(mapView) }

        func mapViewRegionIsChanging(_ mapView: MLNMapView) { declutter(mapView) }

        func mapView(_ mapView: MLNMapView, regionDidChangeAnimated animated: Bool) { declutter(mapView) }

        func mapView(_ mapView: MLNMapView, annotationCanShowCallout annotation: any MLNAnnotation) -> Bool { false }
    }
}

/// Tells when it gets its size, because the camera cannot be set before that.
final class OdoMapView: MLNMapView {
    var onResize: (() -> Void)?
    private var size = CGSize.zero

    override func layoutSubviews() {
        super.layoutSubviews()
        // Names on the map would otherwise run through the button.
        attributionButton.backgroundColor = .white.withAlphaComponent(0.85)
        attributionButton.layer.cornerRadius = attributionButton.bounds.height / 2
        if bounds.size != size {
            size = bounds.size
            onResize?()
        }
    }
}

/// The way of the rider from one position to the next.
private struct Glide {
    weak var map: OdoMapView?
    let began: CFTimeInterval
    let duration: CFTimeInterval
    let rider: CLLocationCoordinate2D
    let center: CLLocationCoordinate2D
    let zoom: Double
    let goal: CLLocationCoordinate2D
    var held = false
}

private extension CLLocationCoordinate2D {
    func toward(_ goal: CLLocationCoordinate2D, _ share: Double) -> CLLocationCoordinate2D {
        CLLocationCoordinate2D(
            latitude: latitude + (goal.latitude - latitude) * share,
            longitude: longitude + (goal.longitude - longitude) * share
        )
    }
}

private nonisolated final class MarkerAnnotation: MLNPointAnnotation {
    let marker: MapMarker

    init(_ marker: MapMarker) {
        self.marker = marker
        super.init()
        coordinate = marker.position.coordinate
        title = marker.label
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { nil }
}

private final class MarkerView: MLNAnnotationView {
    init(_ marker: MapMarker) {
        super.init(reuseIdentifier: nil)
        let (size, border, color): (CGFloat, CGFloat, UIColor) =
            switch marker.kind {
            case .home: (36, 0, UIColor(Palette.text))
            case .start: (16, 3, UIColor(Palette.text))
            case .cursor: (20, 3, UIColor(Palette.text))
            case .climb: (18, 0, UIColor(Palette.text))
            case .stop: (20, 4, UIColor(Palette.primary))
            case .rider: (26, 4, UIColor(Color(hex: "#2F7CF6")))
            }
        frame = CGRect(x: 0, y: 0, width: size, height: size)
        backgroundColor = color
        layer.cornerRadius = size / 2
        layer.borderWidth = border
        layer.borderColor = UIColor.white.cgColor
        layer.shadowOpacity = 0.25
        layer.shadowRadius = 5
        layer.shadowOffset = CGSize(width: 0, height: 2)
        layer.zPosition = marker.kind == .rider || marker.kind == .cursor ? 2 : 1
        isUserInteractionEnabled = false
        accessibilityLabel = marker.label
        if marker.kind == .home {
            let symbol = UIImage(systemName: "house", withConfiguration: UIImage.SymbolConfiguration(pointSize: 15, weight: .bold))
            let icon = UIImageView(image: symbol)
            icon.tintColor = .white
            icon.contentMode = .center
            icon.frame = bounds
            addSubview(icon)
        }
        if marker.kind == .climb {
            centerOffset = marker.offset
            let number = UILabel(frame: bounds)
            number.text = marker.label
            number.textColor = .white
            number.textAlignment = .center
            number.font = .monospacedDigitSystemFont(ofSize: 11, weight: .semibold)
            addSubview(number)
            accessibilityLabel = "Climb \(marker.label)"
        }
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { nil }
}

nonisolated extension LatLon {
    var coordinate: CLLocationCoordinate2D { CLLocationCoordinate2D(latitude: lat, longitude: lon) }

    init(_ coordinate: CLLocationCoordinate2D) {
        self.init(lat: coordinate.latitude, lon: coordinate.longitude)
    }
}
