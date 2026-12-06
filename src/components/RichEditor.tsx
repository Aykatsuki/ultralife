import React, { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { useTheme } from '../theme';

export type EditorState = { bold: boolean; underline: boolean; italic: boolean; size: number; font: string; color: string };
export type RichEditorHandle = {
  setHtml: (html: string) => void;
  exec: (cmd: string, value?: string) => void;
  focus: () => void;
  blur: () => void;
};

type Props = {
  placeholder?: string;
  initialHtml: string;
  onChange: (html: string) => void;
  onState?: (s: EditorState) => void;
};

/** Colour used to mean "theme text colour" so notes stay readable in light and dark mode. */
export const DEFAULT_COLOR = '#010101';

/**
 * A lightweight rich-text editor (bold, underline, italic, font, size, colour)
 * built on a WebView with contentEditable — no native modules needed, so it runs in Expo Go.
 */
const RichEditor = forwardRef<RichEditorHandle, Props>(({ placeholder = 'What’s on your mind?', initialHtml, onChange, onState }, ref) => {
  const t = useTheme();
  const web = useRef<WebView>(null);
  const ready = useRef(false);
  const latest = useRef<string>(initialHtml); // survives a WebView reload (e.g. theme change)

  const send = (msg: object) => web.current?.postMessage(JSON.stringify(msg));

  useImperativeHandle(ref, () => ({
    setHtml: (html) => {
      latest.current = html;
      if (ready.current) send({ type: 'setHtml', html });
    },
    exec: (cmd, value) => send({ type: 'exec', cmd, value }),
    focus: () => send({ type: 'focus' }),
    blur: () => send({ type: 'blur' }),
  }));

  const html = useMemo(
    () => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>
  :root { --text:${t.text}; --muted:${t.textTertiary}; }
  html,body { margin:0; padding:0; background:transparent; color:var(--text);
    font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text',Roboto,'Helvetica Neue',sans-serif; font-size:17px; line-height:1.55; -webkit-text-size-adjust:100%; }
  #ed { min-height:100vh; padding:4px 2px 120px; outline:none; word-wrap:break-word; caret-color:${t.tint}; }
  #ed:empty:before { content:attr(data-placeholder); color:var(--muted); pointer-events:none; }
  #ed div, #ed p { margin:0; }
  [style*="rgb(1, 1, 1)"], font[color="#010101"] { color:var(--text) !important; }
  ::selection { background:${t.tint}44; }
</style></head><body>
<div id="ed" contenteditable="true" data-placeholder="${placeholder.replace(/"/g, '&quot;')}"></div>
<script>
  var ed = document.getElementById('ed');
  function post(o){ window.ReactNativeWebView.postMessage(JSON.stringify(o)); }
  function clean(){ if (ed.innerHTML === '<br>' || ed.innerText.trim()==='' && !ed.querySelector('img')) { if(ed.innerHTML!=='') ed.innerHTML=''; } }
  var timer;
  function changed(){ clean(); clearTimeout(timer); timer=setTimeout(function(){ post({type:'change', html: ed.innerHTML}); }, 250); state(); }
  function state(){
    try {
      var c = document.queryCommandValue('foreColor') || '';
      post({type:'state', bold:document.queryCommandState('bold'), italic:document.queryCommandState('italic'),
        underline:document.queryCommandState('underline'), size:parseInt(document.queryCommandValue('fontSize')||'3',10)||3,
        font:document.queryCommandValue('fontName')||'', color:c});
    } catch(e){}
  }
  ed.addEventListener('input', changed);
  document.addEventListener('selectionchange', state);
  function handle(e){
    var m; try { m = JSON.parse(e.data); } catch(err){ return; }
    if (m.type==='setHtml'){ ed.innerHTML = m.html || ''; clean(); }
    else if (m.type==='exec'){
      document.execCommand('styleWithCSS', false, true);
      document.execCommand(m.cmd, false, m.value);
      changed(); ed.focus();
    }
    else if (m.type==='focus'){ ed.focus(); }
    else if (m.type==='blur'){ ed.blur(); }
  }
  window.addEventListener('message', handle);
  document.addEventListener('message', handle);
  post({type:'ready'});
</script></body></html>`,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t.dark],
  );

  const onMessage = (e: WebViewMessageEvent) => {
    let m: any;
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (m.type === 'ready') {
      ready.current = true;
      send({ type: 'setHtml', html: latest.current });
    } else if (m.type === 'change') {
      latest.current = m.html;
      onChange(m.html);
    }
    else if (m.type === 'state') onState?.(m);
  };

  return (
    <View style={{ flex: 1 }}>
      <WebView
        ref={web}
        originWhitelist={['*']}
        source={{ html }}
        onMessage={onMessage}
        onLoadStart={() => {
          ready.current = false;
        }}
        style={{ backgroundColor: 'transparent', flex: 1 }}
        containerStyle={{ backgroundColor: 'transparent' }}
        keyboardDisplayRequiresUserAction={false}
        hideKeyboardAccessoryView
        scrollEnabled
        showsVerticalScrollIndicator={false}
        automaticallyAdjustContentInsets={false}
        javaScriptEnabled
      />
    </View>
  );
});

export default RichEditor;
