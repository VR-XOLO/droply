// Characters some systems refuse in file names, plus ones that can disguise a name.
const UNSAFE_CHARACTERS = /[\\:*?"<>|\p{Cc}\p{Cs}\p{Bidi_Control}]/gu;
const WINDOWS_DEVICE = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;

/** A path such as "photos/2024/a.jpg" that can never point outside its folder. */
export function isRelativePath(path) {
  return path.split('/').every((part) => part !== '' && part !== '.' && part !== '..');
}

function cleanName(name) {
  const cleaned = name.replace(UNSAFE_CHARACTERS, '_').replace(/[. ]+$/, '_');
  return WINDOWS_DEVICE.test(cleaned) ? `_${cleaned}` : cleaned;
}

export function splitPath(path) {
  const cut = path.lastIndexOf('/') + 1;
  return { folder: path.slice(0, cut), name: path.slice(cut) };
}

/** "a.txt", then "a (1).txt", "a (2).txt" and so on. */
export function* numberedPaths(path) {
  yield path;
  const { folder, name } = splitPath(path);
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  for (let number = 1; ; number += 1) yield `${folder}${stem} (${number})${extension}`;
}

/** Make every path safe to save and different from the others, ignoring upper and lower case. */
export function cleanPaths(files) {
  const taken = new Set();
  return files.map((file) => {
    const wanted = file.path.split('/').map(cleanName).join('/');
    for (const path of numberedPaths(wanted)) {
      if (taken.has(path.toLowerCase())) continue;
      taken.add(path.toLowerCase());
      return { ...file, path, ...splitPath(path) };
    }
    return file;
  });
}
