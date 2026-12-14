const fs = require('node:fs');

// Read before creating the window so a returning player never sees the wrong
// mode at launch. This preference is independent of campaign progress.
function readFullscreen(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))?.fullscreen !== false;
  } catch {
    return true;
  }
}

function saveFullscreen(file, fullscreen) {
  const temporary = `${file}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temporary, JSON.stringify({ fullscreen }) + '\n');
    fs.renameSync(temporary, file);
  } catch (error) {
    console.warn('Could not save the fullscreen preference:', error.message);
  }
}

module.exports = { readFullscreen, saveFullscreen };
