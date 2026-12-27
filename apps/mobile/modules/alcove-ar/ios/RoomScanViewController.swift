import RoomPlan
import UIKit

/// Apple's guided room scan, with Cancel and Finish buttons.
/// Completes with nil if the shopper cancels.
final class RoomScanViewController: UIViewController, RoomCaptureViewDelegate {
  private let completion: (Result<CapturedRoom?, Error>) -> Void
  private var captureView: RoomCaptureView!
  private let finishButton = UIButton(configuration: .filled())
  private var isCancelled = false
  private var isDone = false

  init(completion: @escaping (Result<CapturedRoom?, Error>) -> Void) {
    self.completion = completion
    super.init(nibName: nil, bundle: nil)
  }

  // RoomCaptureViewDelegate requires NSCoding, but this screen is never archived.
  required init?(coder: NSCoder) {
    fatalError("RoomScanViewController can't be created from a storyboard")
  }

  override func viewDidLoad() {
    super.viewDidLoad()
    captureView = RoomCaptureView(frame: view.bounds)
    captureView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    captureView.delegate = self
    view.addSubview(captureView)

    let cancelButton = UIButton(configuration: .gray())
    cancelButton.setTitle("Cancel", for: .normal)
    cancelButton.addAction(UIAction { [weak self] _ in self?.cancel() }, for: .touchUpInside)
    finishButton.setTitle("Finish scan", for: .normal)
    finishButton.addAction(UIAction { [weak self] _ in self?.finish() }, for: .touchUpInside)

    let buttons = UIStackView(arrangedSubviews: [cancelButton, finishButton])
    buttons.spacing = 12
    buttons.distribution = .fillEqually
    buttons.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(buttons)
    NSLayoutConstraint.activate([
      buttons.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 20),
      buttons.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -20),
      buttons.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -12),
      buttons.heightAnchor.constraint(equalToConstant: 50),
    ])
  }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    UIApplication.shared.isIdleTimerDisabled = true
    captureView.captureSession.run(configuration: RoomCaptureSession.Configuration())
  }

  override func viewWillDisappear(_ animated: Bool) {
    super.viewWillDisappear(animated)
    UIApplication.shared.isIdleTimerDisabled = false
  }

  private func finish() {
    finishButton.isEnabled = false
    captureView.captureSession.stop()  // RoomPlan now builds the room and calls didPresent.
  }

  private func cancel() {
    isCancelled = true
    captureView.captureSession.stop()
    complete(.success(nil))
  }

  func captureView(shouldPresent roomDataForProcessing: CapturedRoomData, error: Error?) -> Bool {
    if let error, !isCancelled {
      complete(.failure(error))
      return false
    }
    return !isCancelled
  }

  func captureView(didPresent processedResult: CapturedRoom, error: Error?) {
    if let error {
      complete(.failure(error))
    } else {
      complete(.success(processedResult))
    }
  }

  private func complete(_ result: Result<CapturedRoom?, Error>) {
    guard !isDone else { return }
    isDone = true
    dismiss(animated: true) { [completion] in completion(result) }
  }
}
