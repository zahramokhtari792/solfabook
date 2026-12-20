import { Dimensions, Platform, ToastAndroid } from "react-native";
import Constants from "expo-constants";
import { toJalaali } from 'jalaali-js';
// import dayjs from 'dayjs';
import * as Localization from "expo-localization";



var jalaali = require('jalaali-js');

const { width: deviceWidth, height: deviceHeight } = Dimensions.get('window');


export function isUserIranian() {
    const locales = Localization.getLocales();

    const hasIranRegion = locales.some((locale) => locale.regionCode === "IR");

    const isTehranTimezone =
        Intl.DateTimeFormat().resolvedOptions().timeZone === "Asia/Tehran";


    return hasIranRegion || isTehranTimezone;
}
export const appName = () => {
    return Constants?.expoConfig?.name;
}
export function formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const k = 1024;
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + units[i];
}

export function filterByFirstLetter(arr, letter) {
  return arr.filter(item => 
    typeof item?.word === "string" && item?.word.charAt(0).toLowerCase() === letter.toLowerCase()
  );
}



export const appVersion = () => {
    return Constants?.expoConfig?.version;
}

export const chunkArray = (array, size) => {
  const result = [];
  for (let i = 0; i < array?.length; i += size) {
    result.push(array?.slice(i, i + size));
  }
  return result;
};
export const validateEmail = (email) => {

        if (email.match(
            /^(([^<>()[\]\\.,;:\s@\"]+(\.[^<>()[\]\\.,;:\s@\"]+)*)|(\".+\"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/
        )) {
            return true;
        } else {
            return false;
        }
    };
export const validatePhone = (phone) => {
        if (phone.match(/^09\d{9}$/)) {
            return true;
        } else {
            return false;
        }
    };
export const getColumnsCount = () => {
    if (deviceWidth >= 1024) {
        //desktop
        return 4;
    } else if (deviceWidth >= 768) {
        //tablet
        return 3;
    } else {
        //phone
        return 2;
    }
}

export const getImageSize = (height, width) => {
    if (height > width) {
        //portrait
        return 300;
    } else if (height < width) {
        //landscape
        return 250;
    } else {
        //square
        return 200;
    }
}

export const generateUniqueCode = () => {
    const timestamp = Date.now();
    const randomPart = Math.floor(Math.random() * 10000); // عدد تصادفی بین 0 تا 9999
    const uniqueCode = timestamp + randomPart;
    return uniqueCode.toString().slice(-10); // 10 رقم آخر را برمی‌گرداند
}

// Helper function to calculate contrast ratio
export const calculateContrastRatio = (bgColor, textColor) => {
  // Convert hex colors to RGB values
  const bgRgb = hexToRgb(bgColor);
  const textRgb = hexToRgb(textColor);
  // Calculate luminance for background and text
  const bgLum = (0.2126 * bgRgb.r + 0.7152 * bgRgb.g + 0.0722 * bgRgb.b) / 255;
  const textLum = (0.2126 * textRgb.r + 0.7152 * textRgb.g + 0.0722 * textRgb.b) / 255;
  // Calculate contrast ratio
  const contrastRatio = (Math.max(bgLum, textLum) + 0.05) / (Math.min(bgLum, textLum) + 0.05);
  return contrastRatio;
}

// Helper function to convert hex color to RGB
export const hexToRgb = (hex)=> {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    g: parseInt(result[3], 16)
  } : null;
}

export const cleanText = (text) => text?.replace(/(<([^>]+)>)/gi, "")?.replace(/\&nbsp;/g, '')?.replace(/\&ldquo;/g, '')?.replace(/\&rdquo;/g, '')?.replace(/\&hellip;/g, '')?.replace(/\&zwnj;/g, '‌')?.replace(/\&raquo;/g, '')?.replace(/\&laquo;/g, '')?.replace(/\&quot;/g, '');

export const showToastOrAlert = (message) => {
    Platform.OS === 'android' ? ToastAndroid.show(message, ToastAndroid.SHORT) : alert(message);
};

export const formatPrice =  (text) => text?.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");

export const formatDateTime = (isoDate) => {
    if (!isoDate) return '';
    const date = new Date(isoDate);
    if (isNaN(date.getTime())) return '';
    const { jy, jm, jd } = jalaali.toJalaali(date.getFullYear(), date.getMonth() + 1, date.getDate());
    
    // گرفتن ساعت و دقیقه
    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');

    return `${jy}/${jm}/${jd} - ${hours}:${minutes}`;
};

export const formatDate = (isoDate) => {
    if (!isoDate) return '';
    const date = new Date(isoDate);
    if (isNaN(date.getTime())) return '';
    const { jy, jm, jd } = jalaali.toJalaali(date.getFullYear(), date.getMonth() + 1, date.getDate());
    return `${jy}/${jm}/${jd}`;
  };

const weekDaysFa = [
    'یکشنبه',
    'دوشنبه',
    'سه‌شنبه',
    'چهارشنبه',
    'پنجشنبه',
    'جمعه',
    'شنبه',
];
  
const persianMonths = [
    '',
    'فروردین',
    'اردیبهشت',
    'خرداد',
    'تیر',
    'مرداد',
    'شهریور',
    'مهر',
    'آبان',
    'آذر',
    'دی',
    'بهمن',
    'اسفند',
];

const padZero = (num) => (num < 10 ? `0${num}` : `${num}`);
const jalaliMonthNames = {
    fa: persianMonths.slice(1),
    en: ['Farvardin', 'Ordibehesht', 'Khordad', 'Tir', 'Mordad', 'Shahrivar', 'Mehr', 'Aban', 'Azar', 'Dey', 'Bahman', 'Esfand'],
    tr: ['Farvardin', 'Ordibehesht', 'Khordad', 'Tir', 'Mordad', 'Shahrivar', 'Mehr', 'Aban', 'Azar', 'Dey', 'Bahman', 'Esfand'],
    ar: ['فروردين', 'أرديبهشت', 'خرداد', 'تير', 'مرداد', 'شهريور', 'مهر', 'آبان', 'آذر', 'دي', 'بهمن', 'إسفند'],
};

const localizeDateDigits = (value, lang) => {
    const digits = lang === 'fa'
        ? '۰۱۲۳۴۵۶۷۸۹'
        : lang === 'ar'
            ? '٠١٢٣٤٥٦٧٨٩'
            : '0123456789';

    return String(value).replace(/\d/g, digit => digits[Number(digit)]);
};

// Format Gregorian timestamps as a readable Jalali date in the active app language.
export const formatJalaliDate = (value, lang = 'fa') => {
    if (!value) return '';

    const date = value instanceof Date ? value : new Date(value);
    if (!Number.isFinite(date.getTime())) return '';

    const { jy, jm, jd } = toJalaali(
        date.getFullYear(),
        date.getMonth() + 1,
        date.getDate(),
    );

    const language = String(lang || 'fa').toLowerCase().split('-')[0];
    const monthNames = jalaliMonthNames[language] || jalaliMonthNames.fa;
    const day = localizeDateDigits(jd, language);
    const year = localizeDateDigits(jy, language);
    const month = monthNames[jm - 1];

    return language === 'en'
        ? `${month} ${day}, ${year}`
        : `${day} ${month} ${year}`;
};


export const getNext20DaysJalaali = () => {
    const days = [];
    for (let i = 0; i < 20; i++) {
        const date = new Date();
        date.setDate(date.getDate() + i);
        const dayOfWeek = date.getDay();
        const jDate = toJalaali(date.getFullYear(), date.getMonth() + 1, date.getDate());
        const weekday = weekDaysFa[dayOfWeek];
        const monthName = persianMonths[jDate.jm];
        const day = jDate.jd;
        const value = `${date.getFullYear()}-${padZero(date.getMonth() + 1)}-${padZero(date.getDate())}`;
        days.push({
          id: i + 1,
          weekday: weekday,
          date: `${day} ${monthName}`,
          value: value,
        });
    }
    return days;
};

export function generateTimeSlots(startTime, endTime, intervalMinutes) {
    const slots = [];
  
    const parseTime = (timeStr) => {
      const [h, m] = timeStr?.split(':').map(Number);
      return [h, m];
    };
  
    let [startHour, startMinute] = parseTime(startTime);
    let [endHour, endMinute] = parseTime(endTime);
  
    let start = new Date();
    start.setHours(startHour, startMinute, 0, 0);
  
    let end = new Date();
    end.setHours(endHour, endMinute, 0, 0);
  
    if (end <= start) {
      end.setDate(end.getDate() + 1);
    }
    let id = 1;
    while (start <= end) {
      const hours = start?.getHours()?.toString()?.padStart(2, '0');
      const minutes = start?.getMinutes()?.toString()?.padStart(2, '0');
      slots.push({id: id, value: `${hours}:${minutes}`});
      start = new Date(start.getTime() + intervalMinutes * 60000);
      id++
    }
  
    return slots;
}

export function isMoreThan4HoursFromNow(dateString, timeString) {
    const targetDateTime = new Date(`${dateString}T${timeString}:00`);
    const now = new Date();
    const diffMs = targetDateTime - now;
    const diffHours = diffMs / (1000 * 60 * 60);
    return diffHours >= 4;
}
  
export const blurhash = '|rF?hV%2WCj[ayj[a|j[az_NaeWBj@ayfRayfQfQM{M|azj[azf6fQfQfQIpWXofj[ayj[j[fQayWCoeoeaya}j[ayfQa{oLj?j[WVj[ayayj[fQoff7azayj[ayj[j[ayofayayayj[fQj[ayayj[ayfjj[j[ayjuayj[';


export const handleError = (error) => {
    try {
      if (error?.response?.status == 409) {
        const message = error?.response?.data?.message || "خطایی رخ داد";
        showToastOrAlert(`${message}`);
      } else if (error?.response?.status == 401) {
        showToastOrAlert('لطفا وارد شوید.');
      } else { 
        showToastOrAlert('یک خطای غیرمنتظره رخ داده است.');
      }
    } catch (e) {
      showToastOrAlert(`خطای اتصال به اینترنت`);
    }
  };


// یک تاریخ نمونه (مثلاً "2025-05-30")
// export const calculateDaysDifference = (targetDate) => {
//   const now = dayjs();
//   const givenDate = dayjs(targetDate);
//   const diffInDays = now.diff(givenDate, 'day');
//   return diffInDays;
// };
  
////////////////////////////////////////////////////////////////////////////////

// function generateCode(id){
//     const codeElement = document.getElementById('code-'+id);
//     const copyElement = document.getElementById('copyBtn-'+id);
//     const generateElement = document.getElementById('generateBtn-'+id);
    
//     const randomLetters = generateRandomLetters(3);
//     const randomNumbers = generateRandomNumbers(8);
//     const code = ${randomLetters}-${randomNumbers};
    
//     generateElement.style.display = 'none';
//     copyElement.style.display = 'block';
//     codeElement.textContent = code;
    
//     useCode(id, code);
// }

// function generateRandomLetters(length) {
//     const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
//     let result = '';
//     for (let i = 0; i < length; i++) {
//       result += characters.charAt(Math.floor(Math.random() * characters.length));   
//     }
//     return result;
// }

// function generateRandomNumbers(length)
// {
//     return Math.floor(10 ** length * Math.random()).toString().padStart(length, '0');
// }


