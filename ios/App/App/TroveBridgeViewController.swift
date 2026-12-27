import Capacitor

/// Capacitor finds plugins from npm packages on its own. A plugin that lives in
/// the app itself has to be registered here.
final class TroveBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(TroveNativePlugin())
    }
}
