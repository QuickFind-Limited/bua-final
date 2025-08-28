// Direct test of recording functionality
const { app, BrowserWindow } = require('electron');
const path = require('path');

app.whenReady().then(() => {
  const testWindow = new BrowserWindow({
    width: 800,
    height: 600,
    webPreferences: {
      contextIsolation: false,
      nodeIntegration: true
    }
  });

  testWindow.loadURL('https://www.google.com');

  testWindow.webContents.on('did-finish-load', () => {
    console.log('Page loaded, injecting recording script...');
    
    const recordingScript = `
      (function() {
        console.log('[TEST] Recording script injected!');
        window.__testRecording = { clicks: [] };
        
        // Simple click listener
        document.addEventListener('click', function(e) {
          console.log('[TEST-CLICK] Click detected on:', e.target.tagName);
          window.__testRecording.clicks.push({
            tagName: e.target.tagName,
            id: e.target.id,
            text: e.target.textContent?.substring(0, 50)
          });
        }, true);
        
        console.log('[TEST] Event listeners attached');
        return 'Script injected successfully';
      })();
    `;
    
    testWindow.webContents.executeJavaScript(recordingScript)
      .then(result => {
        console.log('Script injection result:', result);
        
        // Open DevTools to see console output
        testWindow.webContents.openDevTools({ mode: 'detach' });
        
        // Test retrieval after 5 seconds
        setTimeout(() => {
          testWindow.webContents.executeJavaScript('window.__testRecording')
            .then(data => {
              console.log('Recording data retrieved:', data);
            })
            .catch(err => {
              console.error('Failed to retrieve recording data:', err);
            });
        }, 5000);
      })
      .catch(err => {
        console.error('Failed to inject script:', err);
      });
  });
});

app.on('window-all-closed', () => {
  app.quit();
});