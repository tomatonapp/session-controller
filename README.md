# `@tomatonapp/session-controller`: the site's side of a room

The site's side of a room, in the browser: a React hook that follows a session over the room's socket, plays its views in the app's sandboxed frame and passes on a person's action.
The devkit and the site draw a room with it, each with controls of its own.

```sh
npm install github:tomatonapp/session-controller
```

Changes from outside are not taken. A security problem is reported as [`SECURITY.md`](https://github.com/tomatonapp/session-controller/blob/main/SECURITY.md) says.

`@tomatonapp/session-controller` runs in the browser. A room on the screen is two parties: the session controller on the site's page, and the app author's script in the sandboxed frame. It talks to the frame and to the room, and draws nothing but the frame. The devkit and the site use the same code. It is React, with Effect where Effect makes a file plainer.

**A room is a sync app's or an async one's**, by the type its app is of. A sync session goes scene by scene and is played in the frame at the person's pace; an async one goes on by the clock, a tick at a time, and each view is shown as it arrives. Each has a hook, a connection and a frame of its own, and a page uses those of the room's app. What is said below is of a sync room, but for ["An async room"](#an-async-room).

The frame, why it is untrusted, and the messages it and the page send each other, five in a sync app and four in an async one, are in [`tomaton-app`'s `docs/frame.md`](https://github.com/tomatonapp/tomaton-app/blob/main/docs/frame.md). This README says what the session controller does with them.

## Where things are

| File | Holds |
|---|---|
| `src/index.ts` | the entry; it lists every file in reading order |
| `src/use_session_controller.ts` | `useSessionController`, the hook a page calls |
| `src/session_frame.tsx` | `SessionFrame`, the frame, the one element the package draws |
| `src/sandboxed_frame.tsx` | what the frame of either type of room is, and all it may do |
| `src/shared_hooks.ts` | what both hooks are made of |
| `src/room_connection.ts`, `src/room_app.ts` | what the hook is handed: the connection, the words, the actors |
| `src/room_socket/` | the connection over a WebSocket, and its one message, `liveSession`; `room_following.ts` opens a socket again when it closes, for both types of room |
| `src/messenger/` | the five messages, their schemas, and the messenger between the frame and the room |
| `src/playback/` | the playback and the keys of the page |
| `src/controller_state.ts`, `src/views_in_order.ts` | the state the hook holds; the views laid out one by one |
| `src/settings/settings.ts` | sound, and the interval between views, kept in local storage |

And an async room's, beside those:

| File | Holds |
|---|---|
| `src/use_async_session_controller.ts` | `useAsyncSessionController`, the hook a page calls |
| `src/async_session_frame.tsx` | `AsyncSessionFrame`, the frame |
| `src/async_room_connection.ts` | the connection the hook is handed |
| `src/room_socket/async_room_messages.ts`, `src/room_socket/async_socket_room_connection.ts` | the socket's messages, and the connection over it |
| `src/messenger/async_messages.ts`, `src/messenger/async_show_message.ts` | the four messages with the frame, and its `show` |
| `src/async_controller_state.ts`, `src/countdown.ts`, `src/action_pace.ts` | the state the hook holds: the session, the countdown, and how often an action is passed on |
| `src/use_async_playback.ts` | `useAsyncPlayback`, the hook that plays a finished session back |
| `src/async_playback.ts`, `src/async_recording.ts` | the state that hook holds, and what each input makes of it; the seconds a server gives |

Three more entries hold nothing of the browser, so Node runs them: `@tomatonapp/session-controller/messages`, `@tomatonapp/session-controller/live-session-message` and `@tomatonapp/session-controller/async-room-messages`. A back end writes a sync room's message with `liveSessionMessageOf`, and an async room's with `asyncSessionMessageOf` and `asyncViewMessageOf`, and reads an action with `readAsyncActionMessage`.

## The messages, on the site's side

- What the frame sends is taken from its own window alone and read for its shape with a schema (`readMessageToSite`); of each message only the fields it declares are kept.
- An action is passed to the room only while the view last sent said the person is active, and for the scene the session is at.
- `config` is sent after every `ready` and whenever the words change.
- `show` carries `isActive`, `info`, `submittedAction`, `awaitedActors` and `result` with the latest view only. The latest view is sent again, alone, when only those change.
- Only the `shown` of the last `show` sent counts, and a frame that never says it is moved on from after `LONGEST_SECONDS_FOR_A_VIEW_CHANGE` (10 s): `shown` is a hint and never a condition ([`tomaton-app`'s `docs/frame.md`](https://github.com/tomatonapp/tomaton-app/blob/main/docs/frame.md) says why).

## An async room

```tsx
const connection = useMemo(() => asyncSocketRoomConnectionOf({ address }), [address]);
const { frame, countdownSeconds, elapsedMilliseconds, sessionMilliseconds } = useAsyncSessionController({ connection, words, actors, frameAddress });
return <AsyncSessionFrame {...frame} />;
```

`useAsyncSessionController` gives:

| Value | Holds |
|---|---|
| `frame` | what `AsyncSessionFrame` is drawn with |
| `isFrameSilent` | whether the frame has not said `ready` in time |
| `countdownSeconds` | the whole seconds until the first tick, down to 1; undefined before a session is known and once the ticks have begun |
| `elapsedMilliseconds`, `sessionMilliseconds` | the session's time at the latest view, and its length; undefined before a session is known |
| `result`, `hasFailed` | how the session ended, once it is over |
| `isSoundOn`, `onSoundSwitch` | the sound setting, the same one a sync room has |

- **The page is drawn again with each view**, up to 33 times a second, so it hands the hook the same `connection`, `words` and `actors` each time and does no heavy work in the component that calls it.
- **Each view is shown at once**, with a `show` that carries the session's time. There is no interval and no view before it, and only the latest view is held. It is sent again, with the number it had, to a frame that says `ready` again and when the sound setting changes.
- **A session that goes on is shown as it goes on, and one that is over as it ended**: its last view, with the result. `useAsyncPlayback` plays it back ([below](#playing-a-finished-session-back)).
- **The countdown is counted on the page's own clock**, from how long the room says it is until the first tick, so the two clocks need not agree. When it is over, the ticks have begun only once the room says so.
- **An action is passed on only while the ticks go on**, never for the audience, and at most one in 30 ms, the latest: a tick takes one action of an actor.

The room's socket carries JSON text both ways (`src/room_socket/async_room_messages.ts` has every field):

| Message | From | Says |
|---|---|---|
| `asyncSession` | room | how the session stands for the viewer: whose views they are, its length, its time, how long until the first tick, the view now, and `result` or `failed` once it is over. Sent when the socket opens, when the first tick starts and when the session is over |
| `asyncView` | room | the view of a tick that differs from the one before, and the session's time at it |
| `action` | page | the action the person chose. It names no actor, since the room knows whom the socket is for |

- Every time in them is a whole number of milliseconds, from 0; a message that says anything else is passed over.
- An action is not answered: what it did is seen in the views. One sent while the socket is closed is dropped, since it was chosen from a view long past when the socket opens again.
- A socket that closed is opened again as a sync room's is, and is asked nothing: `asyncSession` comes first.

### Playing a finished session back

```tsx
const { connection, playback, handlers } = useAsyncPlayback({ connection: roomConnection, readSeconds });
const { frame } = useAsyncSessionController({ connection, words, actors, frameAddress });
```

`useAsyncPlayback` stands between the room's connection and the controller. It is handed that connection, and `readSeconds(from)`, the page's own request for what the viewer was shown from a second of the session on: as many seconds as the server gives at once (`RecordedSecond`), and none past the end. It gives:

| Value | Holds |
|---|---|
| `connection` | the connection to hand `useAsyncSessionController`, the same object while the one it is handed is |
| `playback` | undefined until the session is over; then `positionMilliseconds`, `endMilliseconds`, `isPlaying`, `isLoading` and `hasFailedToLoad` |
| `handlers` | `onPlay`, `onPause` and `onSeek(positionMilliseconds)`, the same functions at each drawing |

- **A recording is played as a connection**: once the room says the session is over, the playback gives the controller the messages a room gives, `asyncSession` and `asyncView`, made from the recording by the page's clock. So the controller, the frame and an app's frontend are the same for a recording as for a session that goes on, and none is told which it is.
- **It begins paused at the end**, as the session ended, and nothing is read until the person plays it or seeks. Play at the end begins again from the start; at the end the result is shown again.
- **It plays at the session's own pace.** A view whose time passed before the page could show it is passed over, so a slow page is not left behind.
- **A seek shows the whole view of that time**, with no result, and goes on playing if it was. The end is a time like any other, but with the result.
- **Seconds are read as they are needed**: from the first one missing at the position, and the next ones once the position is within 3 seconds of the end of what is loaded, one read at a time. What is loaded is kept. The position waits at a second that is not there yet (`isLoading`), and a read that failed stops the playback until the person plays or seeks again.
- **An action is dropped once the session is over**: a frontend sends one as it did during the session, since it is not told.
- **It takes no keys**, since an app's frame may use them.

## What holds here

- **Headless**: `useSessionController` holds the session so far, the playback, the settings, the messenger and the keys, and draws nothing. The controls, the choice of locale and the description are each page's own, with their own words, so the devkit and the site each draw them their own way. The package has no stylesheet and no Markdown reader.
- **It knows nothing of locales**: the page chooses which locale a person reads and hands in the words of it (`RoomWords`).
- **It imports nothing of `tomaton/` or `tomaton-app/`.** It declares the shapes it reads of a session and an app; the devkit checks that theirs fit.
- **`SessionFrame`, or `AsyncSessionFrame`, is drawn once by any page that draws a room** (`sandbox="allow-scripts" allow="autoplay"`). Both are `SandboxedFrame`, so what the frame may do is said in one place. `SessionFrame`'s data attributes say where the playback is (`data-view-index`, `data-view-count`, `data-playing`, `data-seconds-between-views`), which tools that drive the page in a browser read; `AsyncSessionFrame`'s say where the session is (`data-elapsed-milliseconds`, `data-session-milliseconds`, `data-show-number`).
- **A sync room's socket is only read.** The room sends `liveSession`: the first holds every view so far, each after only the views an action brought, with how the session stands now said whole. The connection adds them up and hands the hook the whole live session each time. A socket that closed is opened again, waiting a little longer each time, unless the session is over.
- **An action goes the other way as a request**, by the page's own `sendAction`, because a request has an answer: an action can be refused, and the page needs to say so.
- **The pace is the interval between two views**, counted from when the view before was shown, not from when it was sent. The playback is following (at the latest view, or catching up with it), playing (from an earlier view, at the person's interval) or paused. Next sends a view with its view change; Previous, First, Latest and the slider send the view alone.
- **A live session, or an async one, with `actorIndex` -2 is the revealed views** of a session that is over. The frame is told -1 for it, as for the audience, and nobody is asked for an action.
- **Whose views are shown never changes while a page is open.** Actors do not have the same number of views, so a view is not looked for among another actor's.
- **A schema is written beside the type it reads**, and the compiler refuses the two when they differ (`IsSameType`, `src/same_type.ts`).
- **Effect where it makes a file plainer**: the connections and the reading of the messages. The playback, the state, the settings and the hook are React and plain functions.

## Building and installing

- **The package is built to JavaScript and type declarations**, in `dist/`, which git ignores: `npm run build` (`tsc -p tsconfig.build.json`, which rewrites the `.ts` of each relative import to `.js` and turns JSX into calls of React's automatic runtime). `prepare` runs it, so npm builds the package when it installs it from git, and a clone is built by `npm install`. Node runs no `.ts` file inside `node_modules`, and a bundler of an installed package reads what was built.
- What is built is `src/` without its tests; it has no stylesheet and no other file to serve. An installed package holds `dist/` alone (`files`), so this README links to any other file of the package by its address on GitHub, which `src/test/markdown_links.test.ts` holds.
- **Each entry of `exports` names the built files, and the sources under the condition `tomatonapp-sources`**, which a linked copy (a workspace, or `npm link`) is resolved with, so a page that uses it runs its sources with no build between an edit and its effect ([`tomaton-app`'s `docs/architecture.md`](https://github.com/tomatonapp/tomaton-app/blob/main/docs/architecture.md) says how each tool is told). A tool that is not told it reads `dist/`, which is out of date or missing.
- `npm run build` builds the package.

## Tests

In a clone, `npm install` builds the package, and `npm run lint`, `npm run typecheck` and `npm test` are its three checks, which `.github/workflows/check.yml` runs on every push.

Tested in Node (vitest, with `react-dom/server` for what it draws). Every source file has a test file in a `test` folder beside it, on live sessions and a small app made up in `src/test/live_sessions.ts`, and async sessions in `src/test/async_sessions.ts`. A hook's effects are tested on a page made up in `src/test/made_up_page.ts`. `src/messenger/test/lantern_messages.ts` is the types file generated for a small async app, copied from `tomaton-app`'s tests: `npm run typecheck` checks that the messages here say the same.
