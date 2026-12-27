import ARKit
import QuickLook

/// Apple's AR viewer, locked to the model's real size.
final class PlacementViewController: QLPreviewController, QLPreviewControllerDataSource {
  private let modelURL: URL

  init(modelURL: URL, name: String) {
    self.modelURL = modelURL
    super.init(nibName: nil, bundle: nil)
    title = name
    dataSource = self
  }

  required init?(coder: NSCoder) {
    fatalError("PlacementViewController can't be created from a storyboard")
  }

  func numberOfPreviewItems(in controller: QLPreviewController) -> Int { 1 }

  func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem {
    let item = ARQuickLookPreviewItem(fileAt: modelURL)
    item.allowsContentScaling = false
    return item
  }
}
