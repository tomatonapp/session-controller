# `@tomatonapp/session-controller`: the site's side of a room

The site's side of a room, in the browser: a React hook that follows a session over the room's socket, plays its views in the app's sandboxed frame and passes on a person's action.
The devkit and the site draw a room with it, each with controls of its own.

```sh
npm install github:tomatonapp/session-controller
```

Changes from outside are not taken. A security problem is reported as [`SECURITY.md`](https://github.com/tomatonapp/session-controller/blob/main/SECURITY.md) says.

`@tomatonapp/session-controller` runs in the browser. A room on the screen is two parties: the session controller on the site's page, and the app author's script in the sandboxed frame. It talks to the frame and to the room, and draws nothing but the frame. The devkit and the site use the same code. It is React, with Effect where Effect makes a file plainer.

The frame, why it is untrusted, and the five messages it and the page send each other are in [`tomaton-app`'s `docs/frame.md`](https://github.com/tomatonapp/tomaton-app/blob/main/docs/frame.md). This README says what the session controller does with them.

## Where things are

| File | Holds |
|---|---|
| `src/index.ts` | the entry; it lists every file in reading order |
| `src/use_session_controller.ts` | `useSessionController`, the hook a page calls |
| `src/session_frame.tsx` | `SessionFrame`, the frame, the one element the package draws |
| `src/room_connection.ts`, `src/room_app.ts` | what the hook is handed: the connection, the words, the actors |
| `src/room_socket/` | the connection over a WebSocket, and its one message, `liveSession` |
| `src/messenger/` | the five messages, their schemas, and the messenger between the frame and the room |
| `src/playback/` | the playback and the keys of the page |
| `src/controller_state.ts`, `src/views_in_order.ts` | the state the hook holds; the views laid out one by one |
| `src/settings/settings.ts` | sound, and the interval between views, kept in local storage |

Two more entries hold nothing of the browser, so Node runs them: `@tomatonapp/session-controller/messages` and `@tomatonapp/session-controller/live-session-message`. A back end writes the socket's message with `liveSessionMessageOf`.

## The messages, on the site's side

- What the frame sends is taken from its own window alone and read for its shape with a schema (`readMessageToSite`); of each message only the fields it declares are kept.
- An action is passed to the room only while the view last sent said the person is active, and for the scene the session is at.
- `config` is sent after every `ready` and whenever the words change.
- `show` carries `isActive`, `info`, `submittedAction`, `awaitedActors` and `result` with the latest view only. The latest view is sent again, alone, when only those change.
- Only the `shown` of the last `show` sent counts, and a frame that never says it is moved on from after `LONGEST_SECONDS_FOR_A_VIEW_CHANGE` (10 s): `shown` is a hint and never a condition ([`tomaton-app`'s `docs/frame.md`](https://github.com/tomatonapp/tomaton-app/blob/main/docs/frame.md) says why).

## What holds here

- **Headless**: `useSessionController` holds the session so far, the playback, the settings, the messenger and the keys, and draws nothing. The controls, the choice of locale and the description are each page's own, with their own words, so the devkit and the site each draw them their own way. The package has no stylesheet and no Markdown reader.
- **It knows nothing of locales**: the page chooses which locale a person reads and hands in the words of it (`RoomWords`).
- **It imports nothing of `tomaton/` or `tomaton-app/`.** It declares the shapes it reads of a session and an app; the devkit checks that theirs fit.
- **`SessionFrame` is drawn once by any page that draws a room** (`sandbox="allow-scripts" allow="autoplay"`), so what the frame may do is said in one place. Its data attributes say where the playback is (`data-view-index`, `data-view-count`, `data-playing`, `data-seconds-between-views`), which tools that drive the page in a browser read.
- **The socket is only read.** The room sends `liveSession`: the first holds every view so far, each after only the views an action brought, with how the session stands now said whole. The connection adds them up and hands the hook the whole live session each time. A socket that closed is opened again, waiting a little longer each time, unless the session is over.
- **An action goes the other way as a request**, by the page's own `sendAction`, because a request has an answer: an action can be refused, and the page needs to say so.
- **The pace is the interval between two views**, counted from when the view before was shown, not from when it was sent. The playback is following (at the latest view, or catching up with it), playing (from an earlier view, at the person's interval) or paused. Next sends a view with its view change; Previous, First, Latest and the slider send the view alone.
- **A live session with `actorIndex` -2 is the revealed views** of a session that is over. The frame is told -1 for it, as for the audience, and nobody is asked for an action.
- **Whose views are shown never changes while a page is open.** Actors do not have the same number of views, so a view is not looked for among another actor's.
- **A schema is written beside the type it reads**, and the compiler refuses the two when they differ (`IsSameType`, `src/same_type.ts`).
- **Effect where it makes a file plainer**: the connection and the reading of the two messages. The playback, the state, the settings and the hook are React and plain functions.

## Building and installing

- **The package is built to JavaScript and type declarations**, in `dist/`, which git ignores: `npm run build` (`tsc -p tsconfig.build.json`, which rewrites the `.ts` of each relative import to `.js` and turns JSX into calls of React's automatic runtime). `prepare` runs it, so npm builds the package when it installs it from git, and a clone is built by `npm install`. Node runs no `.ts` file inside `node_modules`, and a bundler of an installed package reads what was built.
- What is built is `src/` without its tests; it has no stylesheet and no other file to serve. An installed package holds `dist/` alone (`files`), so this README links to any other file of the package by its address on GitHub, which `src/test/markdown_links.test.ts` holds.
- **Each entry of `exports` names the built files, and the sources under the condition `tomatonapp-sources`**, which a linked copy (a workspace, or `npm link`) is resolved with, so a page that uses it runs its sources with no build between an edit and its effect ([`tomaton-app`'s `docs/architecture.md`](https://github.com/tomatonapp/tomaton-app/blob/main/docs/architecture.md) says how each tool is told). A tool that is not told it reads `dist/`, which is out of date or missing.
- `npm run build` builds the package.

## Tests

In a clone, `npm install` builds the package, and `npm run lint`, `npm run typecheck` and `npm test` are its three checks, which `.github/workflows/check.yml` runs on every push.

Tested in Node (vitest, with `react-dom/server` for what it draws). Every source file has a test file in a `test` folder beside it, on live sessions and a small app made up in `src/test/live_sessions.ts`. The conventions of [`tomaton`'s `CONVENTIONS.md`](https://github.com/tomatonapp/tomaton/blob/main/CONVENTIONS.md) hold here.
