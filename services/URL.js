export const mainUri = 'https://solfa-book.com';
export const uri = 'https://solfa-book.com/api';
export const imageUri = 'https://solfa-book.com/storage';
export const imageUriDl = 'https://dl.solfa-book.com/files';
export const staticUri = 'https://solfa-book.com/assets';
export const dlUrl = 'https://dl.solfa-book.com/files';

// Solfacast files are stored on the FTP disk and served from the download host.
export const resolveDlUrl = value => {
    const path = String(value ?? '').trim();

    if (!path) {
        return null;
    }

    if (/^https?:\/\//i.test(path)) {
        return path;
    }

    return dlUrl + '/' + path.replace(/^\/+/, '');
};
