# LynxDen SwiftUI

This repository is an independent native-client prototype. Keep the existing LynxDen backend and PWA intact.

- Keep the app entry point small. Organize features and shared code by responsibility from the beginning.
- The first milestone validates GitHub-hosted Xcode builds and local seven-day signing on an iPhone.
- Do not commit signing credentials, profiles, device identifiers, real conversations, health data, or backend secrets.
- Builds are unsigned. Signing and installation happen on the user's local computer.
- A successful simulator check is not real-device acceptance.
