# BrillPrime

BrillPrime is a cross-platform marketplace and delivery application that connects consumers, merchants, and drivers in a single, streamlined experience.

> **Status:** Under active development.

## Overview

BrillPrime helps people discover products from local merchants, place and track orders, and receive deliveries, while giving merchants and drivers the tools to run their operations.

## Key Features

- **Consumers:** Discover products and merchants, manage a cart, place orders, and track deliveries in real time.
- **Merchants:** Manage a storefront and catalog, receive and fulfil orders, and view business insights.
- **Drivers:** Accept and complete deliveries with live tracking support.
- **Platform:** Secure sign-in, verified merchant and driver accounts, notifications, and in-app messaging.

## Platforms

Android, iOS, and web.

## Built With

- [Expo](https://expo.dev) and React Native
- TypeScript
- Expo Router
- A managed cloud backend providing database, authentication, storage, and real-time updates

## Getting Started

### Prerequisites

- Node.js 20 or later
- npm
- Android Studio (for Android) or Xcode on macOS (for iOS)

### Installation

```sh
git clone <repository-url>
cd <repository-folder>
npm ci
cp .env.example .env
```

Fill in `.env` with the configuration values provided by the project maintainers. Never commit your `.env` file.

### Run the app

```sh
npx expo start
```

Then press `a` for Android, `i` for iOS, or `w` for web.

## Scripts

```sh
npm run lint
npm run typecheck
npm test
```

Automated checks run on every pull request.

## Contributing

Contributions from the project team follow this process:

1. Create a feature branch from `preview`.
2. Make your changes with clear, focused commits.
3. Make sure lint, type checks, and tests pass.
4. Open a pull request for review.

## Security

Please do not report security issues through public GitHub issues. Contact us privately at **[security@your-domain.com]** and we will respond promptly.

## License

Copyright © 2026 BrillPrime. All rights reserved.
This software is proprietary. No part of it may be used, copied, or distributed without written permission.

## Contact

BrillPrime Ltd · www.brillprime.com · support@brillprime.com
