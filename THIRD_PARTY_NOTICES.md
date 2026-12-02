# Third-party notices

The MIT licence in LICENSE applies to this project's original code. It does not
replace the licences of dependencies, icons, Steam artwork or Steam itself.
Dependency versions and integrity hashes are recorded in pnpm-lock.yaml.

- **@decky/api 1.1.3** and **@decky/ui 4.11.0**: LGPL-2.1, Steam Deck Homebrew
  contributors. The API bridge is included in the build; the UI is accessed
  through Decky's runtime. Unmodified source is available in the versioned npm
  packages and the [Decky frontend library project](https://github.com/SteamDeckHomebrew/decky-frontend-lib).
  See [licenses/LGPL-2.1.txt](licenses/LGPL-2.1.txt).
- **react-icons 5.3.0**: MIT, copyright 2018 kamijin_fanta. See
  [licenses/react-icons.txt](licenses/react-icons.txt).
- The **FaUserCircle** icon is from **Font Awesome 5 Free**, by Fonticons, Inc.,
  licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  The icon's SVG path is used without modification, with size and colour set by
  the interface. [Font Awesome licence information](https://fontawesome.com/license/free).
- **tslib 2.8.1**: 0BSD, Microsoft Corporation. See
  [licenses/tslib.txt](licenses/tslib.txt).
- React is supplied by the Steam/Decky runtime; the development dependency is
  **React 19.1.1**, MIT, Meta Platforms, Inc. and affiliates.
  See [licenses/react.txt](licenses/react.txt).
- **@decky/rollup**, Rollup, TypeScript, JSZip and other development dependencies
  retain the licence notices shipped in their npm packages. They are used for
  building and testing and are not installed as a backend on the Deck.

The plugin reads the equipped image already supplied by Steam. It does not
redistribute avatar or frame artwork in its repository or ZIP.
