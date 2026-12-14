/* globals SYNC_API_URL */
import React from 'react';
import PropTypes from 'prop-types';
import { TEXTS, LOCAL_STORAGE_KEY_FOR_SYNC_CODE, SYNC_TYPES } from '../../constants';
import Viewer from './Viewer';
import BreadCrumb from '../../components/Breadcrumb';
import { saveToLocalStorage, getStringFromLocalStorage } from '@/util'
import { joinSyncSession, SYNC_SOCKET_OPTIONS, isSessionGone } from '@/util/sync-join';
import { connect } from 'react-redux';
import { setFullScreenMode } from '../../features/actions';
/**
 *
 *
 * @export
 * @class Sync
 * @augments {React.PureComponent<SyncProps, SyncState>}
 */
class Sync extends React.PureComponent {
  /**
   * @typedef {object} SyncProps
   */
  static propTypes = {
    fullScreenMode: PropTypes.bool.isRequired,
    setFullScreenMode: PropTypes.func.isRequired,
    code: PropTypes.string,
    history: PropTypes.object,
  }

  /**
   * @typedef {object} SyncState
   * @property {boolean} connected
   * @property {string} namespaceString
   * @property {any} error
   * @property {boolean} retrying the server is busy or unreachable; trying again
   * @property {any} data
   *
   * @memberof Sync
   */
  state = {
    connected: false,
    namespaceString: '',
    error: null,
    retrying: false,
    data: {},
  };

  // Each join gets a number; an older one still retrying gives up when a
  // newer one starts or the page is left.
  _joinId = 0;

  /**
   * Mount Safe setState
   *
   * @memberof Sync
   */
  _setState = (...args) => this._mounted && this.setState(...args);

  _socket = null;
  _mounted = false;

  render() {
    const { connected, error, retrying } = this.state;
    const { fullScreenMode } = this.props;
    return (
      <div className="row" id="content-root">
        <BreadCrumb links={[{ title: TEXTS.SYNC }]} />
        <div className="wrapper">
          {connected ? (
            <div className='sync-viewer'>
              <div className='sync-controls'>
                <div className='sync-id'>
                  <p>Sync Mode</p>
                  <p className='sync-id'>{this.state.namespaceString}</p>
                </div>
                {<div className='full-screen'>
                  <span>Full screen</span>
                  <input type='checkbox'
                    id='fullscreen-control'
                    className="toggle-checkbox"
                    checked={fullScreenMode}
                    onChange={this.fullScreenView} />
                  <label className="toggle-label" htmlFor='fullscreen-control'></label>
                </div>}
                <div className='exit-button'>
                  <button onClick={this.stopSync}>Exit</button>
                </div>
              </div>
              <Viewer showFullScreen={fullScreenMode} {...this.state} />
            </div>
          ) : (
              <Sync.Form onSubmit={this.handleSubmit} error={error} retrying={retrying} getCode={this.getPrevCode} />
            )}
        </div>
      </div>
    );
  }

  fullScreenView = (event) => {
    const {setFullScreenMode} = this.props;
    setFullScreenMode(event.currentTarget.checked)
  }

  stopSync = () => {
    const {setFullScreenMode} = this.props;
    this._closeSocket();
    this.setState({ connected: false });
    setFullScreenMode(false)

    // Drop the code from the URL so a refresh doesn't reconnect automatically.
    const { code, history } = this.props;
    if (code && history) {
      history.replace('/sync');
    }
  }

  componentDidMount() {
    this._mounted = true;
    this._socketIoReady = this._loadSocketIo();

    window.addEventListener('beforeunload', this._alertOnExit);

    const { code } = this.props;
    if (code) {
      this.handleSubmit(code);
    }
  }

  componentDidUpdate(prevProps) {
    const { code } = this.props;
    if (code && code !== prevProps.code && !this.state.connected) {
      this.handleSubmit(code);
    }
  }

  /**
   * Inject the socket.io client script (once) and resolve when `window.io` is available.
   */
  _loadSocketIo = () =>
    new Promise(resolve => {
      if (window.io !== undefined) {
        resolve();
        return;
      }
      const src = `${SYNC_API_URL}socket.io/socket.io.js`;
      let script = document.querySelector(`script[src="${src}"]`);
      if (script === null) {
        script = document.createElement('script');
        script.src = src;
        document.body.appendChild(script);
      }
      script.addEventListener('load', () => resolve());
      script.addEventListener('error', () => resolve());
    });

  _alertOnExit = e => {
    if (this.state.connected) {
      return (e.returnValue = TEXTS.SYNC_DISCONNECT);
    }
    return null;
  };

  componentWillUnmount() {
    this._mounted = false;
    this._joinId++;
    // Nothing on this page can use the socket once it's left.
    this._closeSocket();
    window.removeEventListener('beforeunload', this._alertOnExit);
  }

  getPrevCode = () => getStringFromLocalStorage(LOCAL_STORAGE_KEY_FOR_SYNC_CODE);

  /**
   * Functional Form Component
   *
   * @static
   * @memberof Sync
   */
  static Form = ({ onSubmit, error, retrying, getCode }) => (
    <React.Fragment>
      <h1>{TEXTS.SYNC_TITLE}</h1>
      <p>{TEXTS.SYNC_DESCRIPTION}</p>
      {retrying ? (
        <h5 className="sync-form-notice">{TEXTS.SYNC_RETRYING}</h5>
      ) : (
        error && <h5 className="sync-form-error">{error === 'ended' ? TEXTS.SYNC_ENDED : TEXTS.SYNC_ERROR}</h5>
      )}
      <form
        className="sync-form"
        onSubmit={e => {
          e.preventDefault();
          onSubmit(e.target.code.value.toUpperCase(), e);
        }}
      >
        <input
          id="code"
          className="sync-form--input"
          name="code"
          type="text"
          placeholder="Enter code. Eg. ABC-XYZ"
          pattern="[A-Z,a-z]{3}-[A-Z,a-z]{3}"
          onKeyUp={e => {
            const typedValue = e.currentTarget.value;
            const typedChar = e.key;
            const hasHyphen = typedValue.includes('-');
            const parsedValue = typedValue.match('^[A-Z,a-z]{3}');
            const d = parsedValue ? parsedValue[0] === typedValue : false;
            if (d && typedChar !== 'Backspace') {
              e.currentTarget.value = typedValue + '-';
            } else if (typedChar === '-' && hasHyphen) {
              e.currentTarget.value = typedValue.replace(/[-]+/g, '-');
            }
          }}
        />
        <button className="sync-form--button">Connect</button>
      </form>
      {getCode() ? (
        <button className="reconnect-btn hollow button secondary"
          onClick={() => { onSubmit(getCode()) }}>Reconnect to {getCode()}</button>
      ) : ''}

    </React.Fragment>
  );

  _closeSocket = () => {
    if (this._socket) {
      this._socket.disconnect();
      this._socket = null;
    }
  };

  /**
   * Handle Submit
   * @param {string} code
   * @memberof ItemList
   */
  handleSubmit = async code => {
    const joinId = ++this._joinId;
    const current = () => this._mounted && joinId === this._joinId;
    this._setState({ error: null, retrying: false });

    const [result] = await Promise.all([
      joinSyncSession(SYNC_API_URL, code, {
        // A busy server (a whole hall joining at once) or a restart: keep
        // trying for a couple of minutes instead of asking people to.
        onRetry: () => current() && this._setState({ retrying: true }),
        isCancelled: () => !current(),
      }),
      this._socketIoReady,
    ]);
    if (!current() || result.reason === 'cancelled') return;
    if (!result.ok || window.io === undefined) {
      this._setState({ error: result.reason || 'unavailable', retrying: false, data: {}, connected: false });
      return;
    }

    const { namespaceString } = result;
    this._closeSocket();
    this._setState({ connected: true, retrying: false, error: null, namespaceString });
    saveToLocalStorage(LOCAL_STORAGE_KEY_FOR_SYNC_CODE, code);

    const socket = window.io(`${SYNC_API_URL}${namespaceString}`, SYNC_SOCKET_OPTIONS);
    this._socket = socket;

    // Only a shabad, bani or ceremony replaces what's shown. The
    // desktop also sends other messages (eg: `settings` whenever a
    // setting such as the translation source changes); taking those
    // as the data left the viewer loading until the next verse.
    const viewerTypes = Object.values(SYNC_TYPES);
    socket.on('data', data => {
      if (data && viewerTypes.includes(data.type)) {
        this._setState({ data });
      }
    });

    // The desktop ended the session (or it timed out).
    const ended = () => {
      if (socket !== this._socket) return;
      this._closeSocket();
      this._setState({ connected: false, data: {}, error: 'ended', namespaceString: '' });
    };
    socket.on('close', ended);
    // Reconnecting after a drop or a server restart works by itself while
    // the session is open; once it has ended the server refuses the socket.
    socket.on('connect_error', error => isSessionGone(error) && ended());
  };
}

const mapStateToProps =({fullScreenMode}) => ({fullScreenMode})

const mapDispatchToProps = {
  setFullScreenMode
}

export default connect(mapStateToProps, mapDispatchToProps)(Sync);