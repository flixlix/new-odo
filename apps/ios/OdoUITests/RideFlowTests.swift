import XCTest

/// Walks through the whole app against a running API: `pnpm dev`, then the simulator placed near Stockach
/// with `xcrun simctl location booted set 47.8528,9.0116`.
final class RideFlowTests: XCTestCase {
    private let app = XCUIApplication()

    override func setUp() {
        continueAfterFailure = false
        app.launchArguments = ["-OdoSignedOut", "YES"]
        app.resetAuthorizationStatus(for: .location)
        app.launch()
    }

    func testFromSignUpToFeedback() {
        signUp()
        onboard()
        plan()
        ride()
    }

    private func signUp() {
        shoot("01-welcome")
        type("Test Rider", into: app.textFields["Name"])
        type("ios-\(Int(Date.now.timeIntervalSince1970))@example.com", into: app.textFields["Email"])
        type("a-long-test-password\n", into: app.secureTextFields["Password"])
    }

    private func onboard() {
        XCTAssert(app.staticTexts["What kind of rider are you?"].waitForExistence(timeout: 20))
        shoot("02-onboarding")
        for _ in 0..<5 { app.buttons["Continue"].tap() }
        app.buttons["Use my location"].tap()
        let allow = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons["Allow While Using App"]
        if allow.waitForExistence(timeout: 5) { allow.tap() }
        XCTAssert(app.staticTexts["Home"].waitForExistence(timeout: 20))
        shoot("03-summary")
        app.buttons["Find my first rides"].tap()
    }

    private func plan() {
        let tile = app.buttons["ride"].firstMatch
        XCTAssert(tile.waitForExistence(timeout: 90))
        wait(4)
        shoot("04-home")
        tile.tap()
        XCTAssert(app.staticTexts["Details"].waitForExistence(timeout: 20))
        wait(3)
        shoot("05-details")
        app.buttons["Show climbs"].firstMatch.tap()
        for page in 6...10 {
            app.scrollViews.firstMatch.swipeUp()
            shoot("\(page < 10 ? "0" : "")\(page)-details")
        }
        app.buttons["Preview"].tap()
        wait(3)
        shoot("11-preview")
        app.scrollViews.firstMatch.swipeUp()
        wait(2)
        shoot("12-preview")
    }

    private func ride() {
        app.buttons["Save this route"].tap()
        app.buttons["Ride this route"].tap()
        shoot("13-ready")
        app.buttons["Start navigation"].tap()
        XCTAssert(app.staticTexts["to go"].waitForExistence(timeout: 10) || app.buttons["End"].exists)
        wait(5)
        shoot("14-ride")
        app.buttons["End"].tap()
        XCTAssert(app.buttons["Finish"].waitForExistence(timeout: 10) || app.buttons["Just right"].exists)
        shoot("15-feedback")
        app.swipeUp()
        app.buttons["Finish"].tap()
        XCTAssert(app.buttons["Plan a custom ride"].waitForExistence(timeout: 20))
        app.buttons["Your profile"].tap()
        XCTAssert(app.staticTexts["Your rides"].waitForExistence(timeout: 10))
        wait(2)
        shoot("16-you")
    }

    private func type(_ text: String, into field: XCUIElement) {
        XCTAssert(field.waitForExistence(timeout: 10))
        field.tap()
        field.typeText(text)
    }

    private func wait(_ seconds: TimeInterval) {
        RunLoop.current.run(until: .now.addingTimeInterval(seconds))
    }

    private func shoot(_ name: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }
}
