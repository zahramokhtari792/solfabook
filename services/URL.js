import { isUserIranian } from "../helpers/Common";

export const mainUri = isUserIranian() ? 'https://solfa-book.com' : 'https://solfabook.com';
export const uri = isUserIranian() ?  'https://solfa-book.com/api' : 'https://solfabook.com/api';
export const imageUri = isUserIranian() ? 'https://solfa-book.com/storage' : 'https://solfabook.com/storage';
export const imageUriDl = isUserIranian() ? 'https://dl.solfa-book.com/files' : 'https://dl.solfabook.com/files';
export const staticUri = isUserIranian() ? 'https://solfa-book.com/assets' : 'https://solfabook.com/assets';
export const dlUrl = isUserIranian() ? 'https://dl.solfa-book.com/files' : 'https://dl.solfabook.com/files';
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
