const tw = require('tailwindcss');
const fs = require('fs');
const path = require('path');

function getFiles(dir) {
  let results = [];
  if (!fs.existsSync(dir)) return results;
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    file = path.join(dir, file);
    const stat = fs.statSync(file);
    if (stat && stat.isDirectory()) {
      if (!file.includes('node_modules') && !file.includes('.next')) {
        results = results.concat(getFiles(file));
      }
    } else if (file.endsWith('.tsx') || file.endsWith('.ts') || file.endsWith('.jsx') || file.endsWith('.js') || file.endsWith('.html')) {
      results.push(file);
    }
  });
  return results;
}

async function build() {
  console.log('Compiling Tailwind v4 CSS...');
  const baseCss = fs.readFileSync('node_modules/tailwindcss/index.css', 'utf8') + '\n@theme { --color-slate-950: #101b18; --color-slate-900: #182823; --color-slate-800: #2c3e36; --color-slate-700: #41554c; --color-slate-100: #faf8f0; --color-slate-50: #fffdf7; }';
  
  const compiler = await tw.compile(baseCss, {
    base: process.cwd(),
    loadStylesheet: async (id, baseDir) => {
      let resolvedPath;
      if (id === 'tailwindcss') {
        resolvedPath = path.join(process.cwd(), 'node_modules/tailwindcss/index.css');
      } else if (id.startsWith('tailwindcss/')) {
        resolvedPath = path.join(process.cwd(), 'node_modules/tailwindcss', id.replace('tailwindcss/', ''));
        if (!resolvedPath.endsWith('.css')) resolvedPath += '.css';
      } else if (id.startsWith('.') || id.startsWith('/') || id.includes('\\')) {
        resolvedPath = path.resolve(baseDir, id);
      } else {
        try {
          resolvedPath = require.resolve(id, { paths: [baseDir, process.cwd()] });
        } catch {
          resolvedPath = path.join(process.cwd(), 'node_modules', id);
        }
      }
      return {
        base: path.dirname(resolvedPath),
        content: fs.readFileSync(resolvedPath, 'utf8')
      };
    }
  });
  
  const files = [...getFiles('app'), ...getFiles('components')];
  const candidates = new Set();
  
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    const matches = content.match(/[a-zA-Z0-9_\-:/[\].]+/g) || [];
    for (const m of matches) {
      candidates.add(m);
    }
  }
  
  console.log(`Found ${candidates.size} candidate utility classes in ${files.length} source files.`);
  const compiled = compiler.build(Array.from(candidates));
  
  let leafletCss = fs.readFileSync('node_modules/leaflet/dist/leaflet.css', 'utf8');
  leafletCss = leafletCss.replace(/url\(images\//g, 'url(/images/');
  
  const custom = `

:focus-visible { outline: 2px solid #34d399; outline-offset: 3px; }
button,a,input,select,textarea { transition: background-color 160ms, border-color 160ms, box-shadow 160ms; }
button { cursor: pointer; }
@media (prefers-reduced-motion: reduce) { *,*::before,*::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; } }

:root {
  --background: #fbfbf9;
  --foreground: #0f172a;
}

.dark {
  --background: #020617;
  --foreground: #f8fafc;
}

body {
  color: var(--foreground);
  background: var(--background);
  font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
  overflow-x: hidden;
}

/* Glassmorphism and Custom Accents */
.glass-panel {
  background: rgba(255, 255, 255, 0.85);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(226, 232, 240, 0.8);
}

.dark .glass-panel {
  background: rgba(15, 23, 42, 0.85);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(30, 41, 59, 0.8);
}

/* Scrollbar polish */
::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background: #cbd5e1;
  border-radius: 9999px;
}
.dark ::-webkit-scrollbar-thumb {
  background: #334155;
}
`;

  fs.writeFileSync('app/globals.css', leafletCss + '\n' + compiled + '\n' + custom);
  console.log('Successfully wrote combined app/globals.css!');
}

build().catch(err => {
  console.error('Build CSS error:', err);
  process.exit(1);
});
