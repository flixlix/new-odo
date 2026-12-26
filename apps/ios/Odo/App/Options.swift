import OdoKit

extension Choices.Option {
    init(_ value: Value, _ label: String, hint: String? = nil) {
        self.init(value: value, label: label, hint: hint)
    }
}

enum Options {
    static let levels = RiderLevel.allCases.map { Choices<RiderLevel>.Option($0, $0.label, hint: $0.hint) }
    static let bikes = Bike.allCases.map { Choices<Bike>.Option($0, $0.label) }
    static let priorities = Priority.allCases.map { Choices<Priority>.Option($0, $0.label) }
    static let avoidances = Avoidance.allCases.map { Choices<Avoidance>.Option($0, $0.label) }
    static let tags = FeedbackTag.allCases.map { Choices<FeedbackTag>.Option($0, $0.label) }
}
