import ARKit
import ExpoModulesCore
import RoomPlan

public class AlcoveArModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AlcoveAr")

    AsyncFunction("canScanRoom") { () -> Bool in
      RoomCaptureSession.isSupported
    }

    AsyncFunction("canPlaceInRoom") { () -> Bool in
      ARWorldTrackingConfiguration.isSupported
    }

    AsyncFunction("scanRoom") { (promise: Promise) in
      guard let presenter = self.appContext?.utilities?.currentViewController() else {
        promise.reject("ERR_NO_SCREEN", "There is no screen to open the scanner from.")
        return
      }
      MainActor.assumeIsolated {
        let scanner = RoomScanViewController { result in
          switch result {
          case .success(let room): promise.resolve(room.map(RoomScanFormat.dictionary))
          case .failure(let error): promise.reject(error)
          }
        }
        scanner.modalPresentationStyle = .fullScreen
        presenter.present(scanner, animated: true)
      }
    }
    .runOnQueue(.main)

    AsyncFunction("placeInRoom") { (modelUri: URL, name: String, promise: Promise) in
      guard let presenter = self.appContext?.utilities?.currentViewController() else {
        promise.reject("ERR_NO_SCREEN", "There is no screen to open the camera view from.")
        return
      }
      MainActor.assumeIsolated {
        presenter.present(PlacementViewController(modelURL: modelUri, name: name), animated: true) {
          promise.resolve()
        }
      }
    }
    .runOnQueue(.main)
  }
}
