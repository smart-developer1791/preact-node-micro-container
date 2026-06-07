import { useEffect, useRef, useState } from 'preact/hooks';
import { WebContainer } from '@webcontainer/api';
import { Terminal } from 'xterm';
import { FitAddon } from '@xterm/addon-fit';
import 'xterm/css/xterm.css';
import { Play, TerminalSquare, Code2, Globe } from 'lucide-preact';

const files = {
  'index.js': {
    file: {
      contents: `import express from 'express';
const app = express();
const port = 3111;

app.get('/', (req, res) => {
  res.send('Hello from WebContainer Node.js API! 🚀');
});

app.listen(port, () => {
  console.log(\`Server is live at http://localhost:\${port}\`);
});`,
    },
  },
  'package.json': {
    file: {
      contents: `
{
  "name": "micro-server",
  "type": "module",
  "dependencies": {
    "express": "latest",
    "nodemon": "latest"
  },
  "scripts": {
    "start": "nodemon index.js"
  }
}`,
    },
  },
};

let webcontainerInstance: WebContainer | null = null;

export function App() {
  const terminalRef = useRef<HTMLDivElement>(null);
  const [code, setCode] = useState(files['index.js'].file.contents);
  const [url, setUrl] = useState<string | null>(null);
  const [status, setStatus] = useState('Booting WebContainer...');
  
  const fitAddonRef = useRef<FitAddon | null>(null);
  const termRef = useRef<Terminal | null>(null);

  useEffect(() => {
    let term: Terminal;

    const init = async () => {
      // 1. Setup Terminal
      term = new Terminal({
        convertEol: true,
        theme: {
          background: '#000000',
          foreground: '#4ade80',
          cursor: '#4ade80'
        },
        fontFamily: 'monospace',
        fontSize: 13,
      });
      termRef.current = term;
      const fitAddon = new FitAddon();
      fitAddonRef.current = fitAddon;
      term.loadAddon(fitAddon);
      
      if (terminalRef.current) {
        term.open(terminalRef.current);
        fitAddon.fit();
      }

      // Handle window resize
      const resizeObserver = new ResizeObserver(() => fitAddon.fit());
      if (terminalRef.current) resizeObserver.observe(terminalRef.current);

      try {
        // 2. Boot WebContainer
        if (!webcontainerInstance) {
          webcontainerInstance = await WebContainer.boot();
        }
        await webcontainerInstance.mount(files);
        setStatus('Installing dependencies...');

        // 3. Setup Server Ready Listener
        webcontainerInstance.on('server-ready', (_port, url) => {
          setUrl(url);
          setStatus('Server Live');
        });

        // 4. Install Dependencies
        const installProcess = await webcontainerInstance.spawn('npm', ['install']);
        installProcess.output.pipeTo(new WritableStream({
          write(data) { term.write(data); }
        }));
        await installProcess.exit;

        setStatus('Ready. Click "Start Server"');

      } catch (err: any) {
        setStatus(`Error: ${err.message}`);
        console.error(err);
      }
    };

    init();

    return () => {
      term?.dispose();
    };
  }, []);

  const saveAndStart = async () => {
    if (!webcontainerInstance) return;
    setStatus('Starting server...');
    setUrl(null);
    
    // Save code back to file system
    await webcontainerInstance.fs.writeFile('/index.js', code);
    
    // Start dev server
    const startProcess = await webcontainerInstance.spawn('npm', ['run', 'start']);
    
    startProcess.output.pipeTo(new WritableStream({
      write(data) { termRef.current?.write(data); }
    }));
    
    // In a real app we'd keep track of the process to kill it before restarting
    // but nodemon handles the restart natively when we save.
  };

  const justSave = async () => {
    if (!webcontainerInstance) return;
    await webcontainerInstance.fs.writeFile('/index.js', code);
    // Nodemon will auto-restart
  };

  return (
    <div class="h-screen flex flex-col font-sans">
      <header class="bg-editor-bg border-b border-panel-border p-3 px-6 flex max-sm:flex-col max-sm:gap-4 items-center justify-between shrink-0">
        <div class="flex items-center gap-3">
          <div class="bg-term-green/20 p-2 rounded-lg">
            <Globe class="text-term-green" size={20} />
          </div>
          <h1 class="font-semibold tracking-wide">Node Micro Container</h1>
        </div>
        <div class="flex max-sm:flex-col items-center gap-4 text-sm">
          <span class="text-slate-400">{status}</span>
          <button 
            onClick={justSave}
            class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded-md transition-colors"
          >
            Save (Auto-restart)
          </button>
          <button 
            onClick={saveAndStart}
            class="flex items-center gap-2 bg-term-green text-black px-4 py-1.5 rounded-md font-medium hover:bg-term-green/90 transition-colors"
          >
            <Play size={16} fill="currentColor" /> Start Server
          </button>
        </div>
      </header>

      <main class="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Left: Editor */}
        <div class="flex-1 flex flex-col min-w-[300px] border-r border-panel-border bg-editor-bg">
          <div class="bg-[#111] px-4 py-2 border-b border-panel-border flex items-center gap-2 text-xs text-slate-400 font-mono">
            <Code2 size={14} /> index.js
          </div>
          <textarea
            value={code}
            onInput={(e) => setCode((e.target as HTMLTextAreaElement).value)}
            class="flex-1 w-full bg-transparent p-4 text-[#d4d4d4] font-mono text-[14px] resize-none focus:outline-none leading-relaxed"
            spellcheck={false}
          />
        </div>

        {/* Right: Preview & Terminal */}
        <div class="flex-1 flex flex-col min-w-[300px] bg-[#000]">
          {/* Browser Preview Area */}
          <div class="h-1/2 flex flex-col border-b border-panel-border bg-[#0f0f0f]">
            <div class="bg-[#111] px-4 py-2 border-b border-panel-border flex items-center gap-3 text-xs">
              <div class="flex gap-1.5">
                <div class="w-2.5 h-2.5 rounded-full bg-red-500"></div>
                <div class="w-2.5 h-2.5 rounded-full bg-yellow-500"></div>
                <div class="w-2.5 h-2.5 rounded-full bg-green-500"></div>
              </div>
              <div class="bg-[#222] px-3 py-1 rounded text-slate-400 flex-1 truncate font-mono text-[11px]">
                {url || 'about:blank'}
              </div>
              <button onClick={() => url && window.open(url, '_blank')} class="text-slate-400 hover:text-white">
                <Globe size={14} />
              </button>
            </div>
            <div class="flex-1 bg-white relative">
              {url ? (
                <iframe src={url} class="absolute inset-0 w-full h-full border-none" />
              ) : (
                <div class="absolute inset-0 flex items-center justify-center text-slate-400 text-sm">
                  Server not running
                </div>
              )}
            </div>
          </div>

          {/* Terminal Area */}
          <div class="h-1/2 flex flex-col">
            <div class="bg-[#111] px-4 py-2 border-b border-panel-border flex items-center gap-2 text-xs text-slate-400 uppercase tracking-wider font-semibold">
              <TerminalSquare size={14} /> Output
            </div>
            <div class="flex-1 p-2 relative">
              <div ref={terminalRef} class="absolute inset-2" />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
