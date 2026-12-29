import CoreLocation
import XCTest

/// Walks through the whole app against a running API: `pnpm dev`, then the simulator placed near Stockach
/// with `xcrun simctl location booted set 47.8528,9.0116`.
nonisolated final class RideFlowTests: XCTestCase {
    @MainActor private lazy var app = XCUIApplication()

    @MainActor func testFromSignUpToFeedback() {
        continueAfterFailure = false
        app.launchArguments = ["-OdoSignedOut", "YES"]
        // Without a stand-in, the public place search has to answer.
        if let places = ProcessInfo.processInfo.environment["ODO_PLACES"] { app.launchArguments += ["-OdoPlaces", places] }
        app.resetAuthorizationStatus(for: .location)
        app.launch()
        signUp()
        onboard()
        plan()
        ride()
        you()
        customRide()
    }
}

@MainActor private extension RideFlowTests {
    var springboard: XCUIApplication { XCUIApplication(bundleIdentifier: "com.apple.springboard") }

    func signUp() {
        shoot("01-welcome")
        type("Test Rider", into: app.textFields["Name"])
        type("ios-\(UUID().uuidString.prefix(8).lowercased())@example.com", into: app.textFields["Email"])
        let password = app.secureTextFields["Password"]
        password.tap()
        // iOS offers a password of its own first.
        let close = app.buttons["Close"]
        if close.waitForExistence(timeout: 5) { close.tap() }
        type("a-long-test-password\n", into: password)
    }

    func onboard() {
        XCTAssert(app.staticTexts["What kind of rider are you?"].waitForExistence(timeout: 20))
        // iOS asks to save the password, in the app or on top of it depending on the version, and sometimes late.
        for _ in 0..<5 {
            if let later = [app, springboard].map({ $0.buttons["Not Now"] }).first(where: { $0.waitForExistence(timeout: 1) }) {
                later.tap()
                // A tap while the sheet still moves in does nothing.
                if later.waitForNonExistence(timeout: 2) { break }
            }
        }
        shoot("02-onboarding")
        for question in [
            "What do you ride?", "What makes a ride a good one?", "How long are you usually out?",
            "What do you rather avoid?", "Where do you usually start?",
        ] {
            press("Continue")
            // In about 1 of 175 tries the simulator cancelled the touch before the finger lifted, and the button rightly
            // did nothing. A second tap has to work. The wait is long because a slow machine took 8 seconds to move on.
            if !app.staticTexts[question].waitForExistence(timeout: 15) { press("Continue") }
            XCTAssert(app.staticTexts[question].waitForExistence(timeout: 5))
            if question == "How long are you usually out?" { setSpeed("02-onboarding-speed", to: 0.6) }
        }
        searchPlace()
        press("Change")
        press("Use my location")
        let allow = springboard.buttons["Allow While Using App"]
        // A slow machine took 18 seconds to ask, and the wait ends as soon as it does.
        if allow.waitForExistence(timeout: 60) { allow.tap() }
        XCTAssert(app.staticTexts["Home"].waitForExistence(timeout: 20))
        shoot("03-summary")
        press("Find my first rides")
        XCTAssert(app.otherElements["Looking for a ride"].firstMatch.waitForExistence(timeout: 10))
        wait(1)
        shoot("04-searching")
    }

    /// The results have to show above the keyboard.
    func searchPlace() {
        type("Stockach", into: app.textFields["Search for a place or address"])
        let result = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Stockach'")).firstMatch
        XCTAssert(result.waitForExistence(timeout: 30))
        wait(1)
        shoot("03-places")
        XCTAssert(result.isHittable)
        XCTAssertLessThan(result.frame.maxY, app.keyboards.firstMatch.frame.minY)
        result.tap()
        XCTAssert(app.buttons["Find my first rides"].waitForExistence(timeout: 5))
    }

    func setSpeed(_ name: String, to position: CGFloat) {
        let slider = app.sliders["Your average speed"]
        XCTAssert(slider.wait(for: \.isHittable, toEqual: true, timeout: 10))
        // The page may still move in.
        wait(1)
        let before = slider.value as? String
        slider.adjust(toNormalizedSliderPosition: position)
        for _ in 0..<20 where slider.value as? String == before { wait(0.5) }
        XCTAssertNotEqual(slider.value as? String, before)
        shoot(name)
    }

    func plan() {
        let tile = app.buttons["ride"].firstMatch
        XCTAssert(tile.waitForExistence(timeout: 90))
        wait(4)
        shoot("04-home")
        tile.tap()
        XCTAssert(app.buttons["Details"].waitForExistence(timeout: 20))
        wait(3)
        shoot("05-details")
        let details = app.scrollViews["details"]
        // Only the greatest climbs show at first.
        let climb = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH 'climb-'")).firstMatch
        for _ in 0..<3 where !climb.isHittable { scroll(details) }
        if climb.exists {
            climb.tap()
            wait(2)
            shoot("06-climb")
            press("Whole ride")
        }
        for page in 7...10 {
            scroll(details)
            wait(1)
            shoot("\(page < 10 ? "0" : "")\(page)-details")
        }
        pickSurface(in: details)
        lookAtShade(in: details)
        preview()
    }

    /// Starts above the floating bar, which would take the finger on a small screen.
    func scroll(_ page: XCUIElement) {
        let start = page.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.6))
        start.press(forDuration: 0.05, thenDragTo: page.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: -0.4)))
    }

    /// Points out one kind of surface, which leaves the rest of the route white.
    func pickSurface(in details: XCUIElement) {
        let asphalt = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Asphalt'")).firstMatch
        for _ in 0..<6 where !asphalt.isHittable { details.swipeDown(velocity: .slow) }
        asphalt.tap()
        wait(2)
        shoot("10-surface-kind")
        // Not every ride has cobblestones, but where there are some, the map shows them.
        let cobblestones = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Cobblestones,'")).firstMatch
        guard cobblestones.exists else { return }
        for _ in 0..<6 where !cobblestones.isHittable { details.swipeDown(velocity: .slow) }
        cobblestones.tap()
        wait(2)
        shoot("10-cobblestones")
        press("Whole ride")
    }

    /// Starts at noon, because the sun may be down when this runs, and points out where there is shade.
    func lookAtShade(in details: XCUIElement) {
        app.navigationBars.buttons.matching(NSPredicate(format: "label CONTAINS ':'")).firstMatch.tap()
        let wheels = app.pickerWheels
        XCTAssert(wheels.firstMatch.waitForExistence(timeout: 5))
        wheels.element(boundBy: 1).adjust(toPickerWheelValue: "12")
        if wheels.count > 3 { wheels.element(boundBy: 3).adjust(toPickerWheelValue: "PM") }
        press("Set start time")
        let shade = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'In the shade'")).firstMatch
        wait(3)
        // Its entries only exist once they have come up.
        for _ in 0..<8 where !shade.isHittable {
            scroll(details)
            wait(1)
        }
        XCTAssert(shade.isHittable, "The ride does not say where there is shade")
        shoot("10-shade")
        shade.tap()
        wait(2)
        shoot("10-shade-kind")
        // Pointing out a kind does not zoom, so a second tap is the way back.
        shade.tap()
    }

    func preview() {
        press("Preview")
        wait(3)
        shoot("11-preview")
        app.scrollViews["sections"].swipeLeft()
        wait(2)
        shoot("12-preview-section")
        press("Ride through")
        wait(6)
        shoot("12-preview-riding")
        press("Pause")
        XCTAssert(app.buttons["Ride through"].waitForExistence(timeout: 5))
    }

    func ride() {
        press("Save this route")
        press("Ride this route")
        shoot("13-ready")
        press("Start navigation")
        XCTAssert(app.staticTexts["to go"].waitForExistence(timeout: 10) || app.buttons["End"].exists)
        wait(5)
        shoot("14-ride")
        // Ending a ride that never began leads back to it, without a question about how it was.
        press("End")
        press("Ride this route")
        press("Start navigation")
        // At the front door there is no way home to look for.
        XCUIDevice.shared.location = XCUILocation(location: CLLocation(latitude: 47.87, longitude: 9.05))
        wait(3)
        press("Report a problem or go home")
        press("Take me home")
        XCTAssert(app.staticTexts["to go"].waitForExistence(timeout: 10) || app.buttons["End"].exists)
        wait(5)
        shoot("14-ride-home")
        press("End")
        XCTAssert(app.buttons["Finish"].waitForExistence(timeout: 10) || app.buttons["Just right"].exists)
        shoot("15-feedback")
        app.swipeUp()
        shoot("15-feedback-photo")
        press("Finish")
        XCTAssert(app.buttons["Plan a custom ride"].waitForExistence(timeout: 20))
        press("Your profile")
        XCTAssert(app.staticTexts["Your rides"].waitForExistence(timeout: 10))
        wait(2)
        shoot("16-you")
    }

    func you() {
        app.swipeUp()
        shoot("17-you")
        for _ in 0..<3 where !app.sliders["Your average speed"].isHittable { app.swipeUp() }
        setSpeed("17-you-speed", to: 0.75)
        app.swipeUp()
        shoot("18-you")
        for _ in 0..<3 { app.swipeDown() }
        // A tap on a page that still moves only stops it.
        wait(1)
        // Below the fold on a small screen.
        if !app.buttons["Add a profile"].isHittable { app.swipeUp(velocity: .slow) }
        wait(1)
        press("Add a profile")
        XCTAssert(app.buttons["Save profile"].waitForExistence(timeout: 10) || app.staticTexts["Colour"].exists)
        wait(1)
        shoot("19-profile")
        app.swipeUp()
        shoot("20-profile")
        app.navigationBars.buttons.firstMatch.tap()
        XCTAssert(app.staticTexts["Your rides"].waitForExistence(timeout: 10))
        app.navigationBars.buttons.firstMatch.tap()
    }

    func customRide() {
        press("Plan a custom ride")
        XCTAssert(app.staticTexts["Plan a ride"].waitForExistence(timeout: 10))
        wait(1)
        shoot("21-custom-ride")
        app.swipeUp()
        shoot("22-custom-ride")
        for _ in 0..<3 where !app.buttons["Find my ride"].isHittable { app.swipeUp() }
        press("Find my ride")
        XCTAssert(app.otherElements["Looking for a ride"].firstMatch.waitForExistence(timeout: 10))
        // Whoever changes their mind gets the form back.
        press("Stop looking")
        press("Find my ride")
        XCTAssert(app.buttons["Stop looking"].wait(for: \.isHittable, toEqual: true, timeout: 5), "The search is out of view")
        wait(1)
        shoot("23-custom-searching")
        XCTAssert(app.buttons["Details"].waitForExistence(timeout: 90))
    }

    /// Taps a button once it can be reached, as the keyboard or an animation may still be in the way.
    func press(_ label: String) {
        let button = app.buttons[label].firstMatch
        XCTAssert(button.wait(for: \.isHittable, toEqual: true, timeout: 10), "\(label) cannot be tapped")
        button.tap()
    }

    func type(_ text: String, into field: XCUIElement) {
        XCTAssert(field.waitForExistence(timeout: 10))
        field.tap()
        field.typeText(text)
    }

    func wait(_ seconds: TimeInterval) {
        RunLoop.current.run(until: .now.addingTimeInterval(seconds))
    }

    func shoot(_ name: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }
}
