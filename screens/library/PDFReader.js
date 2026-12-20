import { useInternetStatus } from '../../hooks/useInternetStatus';
import { useOfflineSubscription } from '../../components/OfflineSubscriptionProvider';
import { downloadLibraryFile } from '../../services/offlineDownloadJobs';
import { useOfflineDownloadRevision } from '../../hooks/useOfflineDownloads';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { dlUrl, uri } from './../../services/URL';
import { useSelector } from 'react-redux';
import Loader from '../../components/Loader';
import makeStyles from '../../styles/NewStyles';
import PDFReaderWebView from './PDFReaderWebView';
import AsyncStorage from '@react-native-async-storage/async-storage';
import AudioPlayer from '../../components/AudioPlayer';
import * as ScreenOrientation from 'expo-screen-orientation';
import { CaptureProtection } from '../../helpers/CaptureProtection';
import AlbumIcon from '../../assets/svg/AlbumIcon';
import { themeColor0 } from '../../theme/Color';
import ModalPlayer from './ModalPlayer';
import { useTranslation } from 'react-i18next';
import * as FileSystem from 'expo-file-system/legacy';
import { useQuery } from '@tanstack/react-query'
import LibraryFileLoadError from '../../components/LibraryFileLoadError';
import { useSubscriptionContentView } from '../../services/useSubscriptionContentView';
import { SafeAreaView } from 'react-native-safe-area-context';

const PDFReader = ({ route }) => {

  if (Platform.OS === 'web') {
    const PDFReaderWeb = require('./PDFReaderWebView.web').default;
    return <PDFReaderWeb route={route} />;
  }

  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en';
  const NewStyles = useMemo(() => makeStyles(lang), [lang]);

  const id = route?.params?.id;
  const userToken = useSelector(state => state.auth?.token);
  const { cacheDirectory, filterData } = useOfflineSubscription();
  const isOnline = useInternetStatus();
  const user = useSelector(state => state.user?.data);
  useSubscriptionContentView(id, userToken);

  const [lastPage, setLastPage] = useState(1);
  const [musicIndex, setMusicIndex] = useState(0);
  const [visible, setVisible] = useState(false);
  const [playing, setPlaying] = useState(false);

  const downloadRevision = useOfflineDownloadRevision();
  const [downloadedPdf, setDownloadedPdf] = useState(false);
  const preferLocalPdf = false;
  const [localPdfUri, setLocalPdfUri] = useState(null);

  /* ---------------- Capture Protection ---------------- */
  useEffect(() => {
    CaptureProtection.prevent();
    return () => CaptureProtection.allow();
  }, []);

  /* ---------------- Orientation ---------------- */
  useEffect(() => {
    ScreenOrientation.unlockAsync().catch(() => { });
    return () => {
      ScreenOrientation.lockAsync(
        ScreenOrientation.OrientationLock.PORTRAIT_UP
      ).catch(() => { });
    };
  }, []);

  /* ---------------- Fetch API ---------------- */

  const fetchFiles = async () => {
    const res = await axios.post(
      `${uri}/fetchFiles`,
      { id },
      {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
      }
    );

    if (!Array.isArray(res?.data?.file_pdf) || !res.data.file_pdf.some(item => item?.file_path)) {
      throw new Error('فایل PDF این کتاب روی سرور در دسترس نیست.');
    }

    return {
      file_pdf: res?.data?.file_pdf || [],
      file_audio: res?.data?.file_audio || [],
    };
  };

  const { data: fileData, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['pdf-reader-files', id, userToken],
    queryFn: fetchFiles,
    enabled: !!userToken && !!id,

    staleTime: 1000 * 60 * 5,
    gcTime: Infinity,

    networkMode: 'offlineFirst',
    retry: false,

    refetchOnMount: isOnline ? 'always' : false,
    refetchOnWindowFocus: false,
  });

  const accessibleData = useMemo(() => isOnline === false ? filterData(['pdf-reader-files', id, userToken], fileData) : fileData, [isOnline, fileData, filterData]);
  const data = useMemo(() => accessibleData?.file_pdf || [], [accessibleData]);
  const audio = useMemo(() => accessibleData?.file_audio || [], [accessibleData]);
  const pdfDownloadKey = data?.[0]?.file_path ? `${cacheDirectory(id, data[0].id, 'pdf')}${id}_${data[0].file_path.split('/').pop()}` : null;

  /* ---------------- Cookie ---------------- */

  const checkCookie = async () => {
    const storedPage = await AsyncStorage.getItem('lastPage');
    const file_id = await AsyncStorage.getItem('file_id');
    if (file_id == id && storedPage) {
      setLastPage(parseInt(storedPage));
    }
  };

  useEffect(() => {
    checkCookie();
  }, []);

  /* ---------------- Local PDF Check ---------------- */

  useEffect(() => {
    let active = true;

    if (!data?.[0]?.file_path) return;

    (async () => {
      try {
        const fileName = data[0].file_path.split('/').pop();
        const cacheDir = cacheDirectory(id, data[0].id, 'pdf');
        const localPath = `${cacheDir}${id}_${fileName}`;
        const donePath = `${localPath}.complete`;

        await FileSystem.makeDirectoryAsync(cacheDir, { intermediates: true });

        const info = await FileSystem.getInfoAsync(localPath);
        const done = await FileSystem.getInfoAsync(donePath);

        if (active) {
          setDownloadedPdf(Boolean(info.exists && done.exists));
          setLocalPdfUri(info.exists && done.exists ? info.uri : null);
        }
      } catch (e) { }
    })();

    return () => { active = false };
  }, [data, downloadRevision, pdfDownloadKey]);

  /* ---------------- Download PDF ---------------- */

  const downloadPdf = async () => {
    if (!pdfDownloadKey) return;
    try {
      const result = await downloadLibraryFile(encodeURI(`${dlUrl}/${data[0].file_path}`), pdfDownloadKey, { markerPath: pdfDownloadKey + '.complete' });
      setDownloadedPdf(true);
      setLocalPdfUri(result.uri);
      // Do not reload the open reader or interrupt its current page after saving.
    } catch { }
  };

  /* ---------------- Loader ---------------- */

  if (isLoading && !fileData) {
    return <Loader />;
  }

  /* ---------------- Render ---------------- */

  if ((isError && !fileData) || (fileData && !data.some(item => item?.file_path))) {
    return <LibraryFileLoadError error={error || new Error('فایل آفلاین در دسترس نیست.')} onRetry={refetch} />;
  }

  return (
    <SafeAreaView edges={{ top: 'off', bottom: 'additive' }} style={NewStyles.container}>

      {audio?.length > 0 && (
        <View>
          <TouchableOpacity
            style={{ padding: 5, marginHorizontal: 15, marginTop: 5, alignSelf: 'flex-end' }}
            onPress={() => setVisible(true)}
          >
            <AlbumIcon color={themeColor0.bgColor(1)} />
          </TouchableOpacity>

          <Text
            style={[
              NewStyles.text10,
              { textAlign: 'center', marginVertical: 10, paddingHorizontal: '5%' }
            ]}
          >
            {audio?.[musicIndex]?.title}
          </Text>

          <ActivityIndicator size="large" color={themeColor0.bgColor(1)} />
        </View>
      )}

      <View style={{ flex: 1 }}>
        <PDFReaderWebView
          downloadedPdf={downloadedPdf}
          downloadPdf={downloadPdf}
          pdfDownloadKey={pdfDownloadKey}
          route={{
            params: {
              pdfUrl: `${dlUrl}/${data?.[0]?.file_path}`,
              id,
              localUri: localPdfUri,
              preferLocal: preferLocalPdf,
            },
          }}
        />
      </View>

      <ModalPlayer
        visible={visible}
        setVisible={setVisible}
        audio={audio}
        musicIndex={musicIndex}
        setMusicIndex={setMusicIndex}
        playing={playing}
        setPlaying={setPlaying}
      />

    </SafeAreaView>
  );
};

export default PDFReader;

const styles = StyleSheet.create({});
