import OdoKit

extension Choices.Option {
    init(_ value: Value, _ label: String, hint: String? = nil, icon: String? = nil) {
        self.init(value: value, label: label, hint: hint, icon: icon)
    }
}

enum Options {
    static let levels = RiderLevel.allCases.map { Choices<RiderLevel>.Option($0, $0.label, hint: $0.hint) }
    static let bikes = Bike.allCases.map { Choices<Bike>.Option($0, $0.label, hint: $0.hint) }
    static let priorities = Priority.allCases.map { Choices<Priority>.Option($0, $0.label, icon: $0.symbol) }
    static let avoidances = Avoidance.allCases.map { Choices<Avoidance>.Option($0, $0.label) }
}

private extension Priority {
    var symbol: String {
        switch self {
        case .nature: "leaf"
        case .flow: "water.waves"
        case .viewpoints: "mountain.2"
        case .cafes: "cup.and.saucer"
        case .challenge: "chart.line.uptrend.xyaxis"
        case .safety: "shield"
        }
    }
}
