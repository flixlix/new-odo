import MapLibre
import OdoKit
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
        if let sourcesAboveBottom {
            map.attributionButtonPosition = .bottomLeft
            map.attributionButtonMargins = CGPoint(x: 16, y: sourcesAboveBottom)
        } else {
            map.attributionButtonPosition = .topLeft
        }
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
    }

    final class Coordinator: NSObject, @MainActor MLNMapViewDelegate {
        private var shown: RouteMap?
        private var annotations: [String: MarkerAnnotation] = [:]
        private var routes: MLNShapeSource?
        private var fade: MLNBackgroundStyleLayer?

        func update(_ map: OdoMapView, to next: RouteMap) {
            let before = shown
            shown = next
            if before?.lines != next.lines { draw() }
            if before?.markers != next.markers { place(next.markers, on: map) }
            if before?.faded != next.faded { pale() }
            if next.chase != nil {
                chase(map)
            } else if before?.frame != next.frame || before?.padding != next.padding || before?.follow != next.follow
                || before?.chase != nil {
                moveCamera(map, animated: before != nil && !UIAccessibility.isReduceMotionEnabled)
            }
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
            fade?.backgroundOpacity = NSExpression(forConstantValue: shown?.faded == true ? 0.38 : 0)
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
            style.addLayer(layer("odo-route", routes, flat: false))
            style.addLayer(layer("odo-paint", routes, flat: true))
            (self.fade, self.routes) = (fade, routes)
            pale()
            draw()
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

        func mapView(_ mapView: MLNMapView, annotationCanShowCallout annotation: any MLNAnnotation) -> Bool { false }
    }
}

/// Tells when it gets its size, because the camera cannot be set before that.
final class OdoMapView: MLNMapView {
    var onResize: (() -> Void)?
    private var size = CGSize.zero

    override func layoutSubviews() {
        super.layoutSubviews()
        if bounds.size != size {
            size = bounds.size
            onResize?()
        }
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
            // Next to the route, so that it does not hide how steep it is.
            centerOffset = CGVector(dx: 15, dy: -13)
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
