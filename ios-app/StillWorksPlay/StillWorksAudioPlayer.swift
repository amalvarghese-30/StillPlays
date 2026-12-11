import AVFoundation
import Foundation
import MediaPlayer

final class StillWorksAudioPlayer: NSObject {
    static let shared = StillWorksAudioPlayer()

    private var player: AVPlayer?
    private var timeObserver: Any?
    var onStateChange: ((String, Double, Double) -> Void)?
    var onCommand: ((String) -> Void)?

    private override init() {
        super.init()
        configureAudioSession()
        configureRemoteCommands()
        observeInterruptions()
    }

    private func configureAudioSession() {
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .default, options: [])
            try session.setActive(true)
        } catch {
            print("AVAudioSession setup error: \(error)")
        }
    }

    private func configureRemoteCommands() {
        let center = MPRemoteCommandCenter.shared()
        center.playCommand.addTarget { [weak self] _ in
            self?.play()
            self?.onCommand?("play")
            return .success
        }
        center.pauseCommand.addTarget { [weak self] _ in
            self?.pause()
            self?.onCommand?("pause")
            return .success
        }
        center.nextTrackCommand.addTarget { [weak self] _ in
            self?.onCommand?("next")
            return .success
        }
        center.previousTrackCommand.addTarget { [weak self] _ in
            self?.onCommand?("prev")
            return .success
        }
        center.changePlaybackPositionCommand.addTarget { [weak self] event in
            guard let posEvent = event as? MPChangePlaybackPositionCommandEvent else { return .commandFailed }
            self?.seek(to: posEvent.positionTime)
            return .success
        }
    }

    private func observeInterruptions() {
        NotificationCenter.default.addObserver(
            forName: AVAudioSession.interruptionNotification,
            object: nil,
            queue: .main
        ) { [weak self] note in
            guard
                let info = note.userInfo,
                let rawType = info[AVAudioSessionInterruptionTypeKey] as? UInt,
                let type = AVAudioSession.InterruptionType(rawValue: rawType)
            else { return }
            if type == .began {
                self?.pause()
                self?.onCommand?("pause")
            }
        }
        NotificationCenter.default.addObserver(
            forName: AVAudioSession.routeChangeNotification,
            object: nil,
            queue: .main
        ) { [weak self] note in
            guard
                let info = note.userInfo,
                let rawReason = info[AVAudioSessionRouteChangeReasonKey] as? UInt,
                let reason = AVAudioSession.RouteChangeReason(rawValue: rawReason),
                reason == .oldDeviceUnavailable
            else { return }
            self?.pause()
            self?.onCommand?("pause")
        }
    }

    func loadAndPlay(url: URL, title: String, artist: String, album: String) {
        configureAudioSession()
        if let obs = timeObserver {
            player?.removeTimeObserver(obs)
            timeObserver = nil
        }
        let item = AVPlayerItem(url: url)
        player = AVPlayer(playerItem: item)
        player?.play()
        updateNowPlaying(title: title, artist: artist, album: album, elapsed: 0, duration: 0, rate: 1.0)

        let interval = CMTime(seconds: 1.0, preferredTimescale: CMTimeScale(NSEC_PER_SEC))
        timeObserver = player?.addPeriodicTimeObserver(forInterval: interval, queue: .main) { [weak self] time in
            guard let self, let curItem = self.player?.currentItem else { return }
            let dur = curItem.duration.seconds.isFinite ? curItem.duration.seconds : 0
            let pos = time.seconds.isFinite ? time.seconds : 0
            let rate = self.player?.rate ?? 0
            self.onStateChange?(rate > 0 ? "playing" : "paused", pos, dur)
            self.updateNowPlaying(title: title, artist: artist, album: album, elapsed: pos, duration: dur, rate: rate)
        }
    }

    func play() {
        player?.play()
    }

    func pause() {
        player?.pause()
    }

    func seek(to seconds: Double) {
        let t = CMTime(seconds: max(0, seconds), preferredTimescale: CMTimeScale(NSEC_PER_SEC))
        player?.seek(to: t)
    }

    private func updateNowPlaying(
        title: String,
        artist: String,
        album: String,
        elapsed: Double,
        duration: Double,
        rate: Float
    ) {
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: title,
            MPMediaItemPropertyArtist: artist,
            MPMediaItemPropertyAlbumTitle: album,
            MPNowPlayingInfoPropertyElapsedPlaybackTime: elapsed,
            MPNowPlayingInfoPropertyPlaybackRate: rate,
        ]
        if duration > 0 {
            info[MPMediaItemPropertyPlaybackDuration] = duration
        }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
    }
}
