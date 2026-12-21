import { useInternetStatus } from '../../hooks/useInternetStatus';
import { useOfflineSubscription } from '../../components/OfflineSubscriptionProvider';
import { downloadLibraryFile } from '../../services/offlineDownloadJobs';
import { useOfflineDownloadRevision } from '../../hooks/useOfflineDownloads';
import OfflineDownloadControl from '../../components/OfflineDownloadControl';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Text,
  TouchableOpacity,
  View
} from 'react-native'
import React, { useEffect, useMemo, useState, useRef } from 'react'
import makeStyles from '../../styles/NewStyles'
import Loader from '../../components/Loader'
import { dlUrl, uri } from '../../services/URL'
import { useSelector } from 'react-redux'
import * as ScreenOrientation from 'expo-screen-orientation'
import { themeColor0, themeColor4 } from '../../theme/Color'
import Video from 'react-native-video'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CaptureProtection } from '../../helpers/CaptureProtection'
import { useTranslation } from 'react-i18next'
import { Ionicons } from '@expo/vector-icons'
import axios from 'axios'
import { useQuery } from '@tanstack/react-query'
import LibraryFileLoadError from '../../components/LibraryFileLoadError'
import * as FileSystem from 'expo-file-system/legacy'
import { useSubscriptionContentView } from '../../services/useSubscriptionContentView';
import { useGlobalAudio } from '../../providers/GlobalAudioProvider';
import { ImageBackground } from 'expo-image';

const VideoPlayer = ({ route, navigation }) => {

  const { t, i18n } = useTranslation()
  const file = route?.params?.file

  const user = useSelector(s => s.user?.data)
  const token = useSelector(s => s.auth?.token)
  const { pausePlayback } = useGlobalAudio();
  useSubscriptionContentView(file?.id, token);

  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en'
  const NewStyles = useMemo(() => makeStyles(lang), [lang])

  const [videoIndex, setVideoIndex] = useState(0)
  const downloadRevision = useOfflineDownloadRevision()
  const { cacheDirectory, canDownloadPath, filterData } = useOfflineSubscription();
  const isOnline = useInternetStatus();

  const [downloadedMap, setDownloadedMap] = useState({})
  const [localUri, setLocalUri] = useState(null)
  const [sourceType, setSourceType] = useState('remote')


  /* ---------------- Helpers ---------------- */

  const getPaths = (item, index) => {

    const id = item?.id ?? index
    const dir = cacheDirectory(file?.id, item?.id, 'video')

    const fileName = item?.file_path?.split('/').pop()

    const localPath = `${dir}${id}_${fileName}`
    const metaPath = `${localPath}.json`

    return { id, dir, localPath, metaPath }

  }

  const ensureDir = async (dir) => {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true })
  }

  const isValid = async (localPath) => {

    const info = await FileSystem.getInfoAsync(localPath)

    return info.exists && info.size > 0

  }

  const deleteCache = async (localPath, metaPath) => {

    await FileSystem.deleteAsync(localPath, { idempotent: true })
    await FileSystem.deleteAsync(metaPath, { idempotent: true })

  }

  /* ---------------- React Query ---------------- */

  const fetchFiles = async () => {

    const res = await axios.post(
      `${uri}/fetchFiles`,
      { id: file?.id },
      { headers: { Authorization: `Bearer ${token}` } }
    )

    if (!Array.isArray(res?.data?.file_video) || !res.data.file_video.some(item => item?.file_path)) {
      throw new Error('فایل ویدئویی این مورد روی سرور در دسترس نیست.');
    }

    return res?.data?.file_video || []

  }

  const { data, isLoading, isError, error, refetch } = useQuery({

    queryKey: ['video-player', file?.id, token],
    queryFn: fetchFiles,

    enabled: !!file?.id && !!token,

    staleTime: 1000 * 60 * 5,
    gcTime: Infinity,

    networkMode: 'offlineFirst',
    retry: false,

    refetchOnMount: isOnline ? 'always' : false,
    refetchOnWindowFocus: false

  })

  const accessibleData = useMemo(() => isOnline === false ? filterData(['video-player', file?.id, token], data) : data, [isOnline, data, filterData]);
  const videos = useMemo(() => accessibleData || [], [accessibleData])
  useEffect(() => { if (videoIndex >= videos.length) setVideoIndex(0); }, [videos.length, videoIndex]);

  /* ---------------- Scan downloaded videos ---------------- */

  useEffect(() => {

    if (!videos.length) return

    let active = true

    const run = async () => {

      const map = {}

      for (let i = 0; i < videos.length; i++) {

        const { id, localPath } = getPaths(videos[i], i)

        const valid = await isValid(localPath)

        if (valid) map[id] = true

      }

      if (active) setDownloadedMap(prev => {
        const keys = Object.keys(map);
        return keys.length === Object.keys(prev).length && keys.every(key => prev[key] === map[key]) ? prev : map;
      })

    }

    run().catch(() => {})
    return () => { active = false }

  }, [videos, downloadRevision])

  /* ---------------- Current video source ---------------- */

  const currentVideo = videos[videoIndex]
  const currentVideoDownloaded = !!downloadedMap[getPaths(currentVideo, videoIndex).id];

  useEffect(() => {

    if (!currentVideo?.file_path) return
    let active = true;

    const run = async () => {

      const { localPath, metaPath } = getPaths(currentVideo, videoIndex)

      if (currentVideoDownloaded) {

        const valid = await isValid(localPath)

        if (!active) return;
        if (valid) {

          setLocalUri(localPath)
          setSourceType('local')

          return

        } else {

          await deleteCache(localPath, metaPath)

        }

      }

      if (active) {
        setLocalUri(null)
        setSourceType('remote')
      }

    }

    run().catch(() => {})
    return () => { active = false };

  }, [videoIndex, currentVideo, currentVideoDownloaded])

  const remoteUri = currentVideo?.file_path
    ? `${dlUrl}/${currentVideo.file_path}`
    : null

  const videoSource = useMemo(() => {

    if (!remoteUri) return undefined

    if (sourceType === 'local' && localUri) {

      return { uri: localUri }

    }

    return {

      uri: encodeURI(remoteUri),
      headers: { Authorization: `Bearer ${token}` }

    }

  }, [localUri, remoteUri, sourceType])

  useEffect(() => {
    if (videoSource?.uri) pausePlayback();
  }, [videoSource?.uri, pausePlayback]);

  /* ---------------- Download ---------------- */

  const downloadHandler = async (item, index) => {
    if (!item?.file_path) return;
    const { id, localPath } = getPaths(item, index);
    try {
      await downloadLibraryFile(encodeURI(`${dlUrl}/${item.file_path}`), localPath, {
        options: { headers: { Authorization: `Bearer ${token}` } }
      });
      setDownloadedMap(prev => ({ ...prev, [id]: true }));
    } catch {}
  }
  useEffect(() => {
    ScreenOrientation.unlockAsync().catch(() => { });
    return () => {
      ScreenOrientation.lockAsync(
        ScreenOrientation.OrientationLock.PORTRAIT_UP
      ).catch(() => { });
    };
  }, []);
  useEffect(() => {
    CaptureProtection.prevent();
    return () => CaptureProtection.allow();
  }, []);

  if (isLoading && !data) {
    return <Loader />
  }
  if ((isError && !data) || (data && !videos.some(item => item?.file_path))) {
    return <LibraryFileLoadError error={error || new Error('فایل ویدئویی آفلاین در دسترس نیست.')} onRetry={refetch} />
  }

  /* ---------------- UI ---------------- */

  return (

    <SafeAreaView style={NewStyles.container} edges={{ top: 'off', bottom: 'additive' }}>

      <ImageBackground
        style={{ flex: 1, paddingTop: 65 }}
        source={{ uri: `${dlUrl}/${file?.image_gallery?.image_path}` }}
        blurRadius={25}
        imageStyle={{
          opacity: 0.5,
          backgroundColor: themeColor4.bgColor(1)
        }}
      >

        {videoSource && (
          <View style={{
            width: '100%',
            backgroundColor: 'black',
            ...(Platform.OS === 'web'
              ? { height: 300 }
              : { aspectRatio: 1 })
          }}>
            <Video
              key={`${videoIndex}_${sourceType}`}
              source={videoSource}
              style={{ width: '100%', height: '100%' }}
              resizeMode="contain"
              controls
            />
          </View>
        )}

        <Text style={[NewStyles.text10, { textAlign: 'center', marginVertical: 20 }]}>
          {currentVideo?.title}
        </Text>

        <FlatList
          data={videos}
          keyExtractor={(item, i) => String(item?.id ?? i)}
          renderItem={({ item, index }) => {

            const { id, localPath } = getPaths(item, index)

            const isDownloaded = !!downloadedMap[id]

            return (

              <TouchableOpacity
                onPress={() => setVideoIndex(index)}
                style={[
                  NewStyles.row,
                  { width: '90%', alignSelf: 'center', paddingVertical: 15, gap: 25 }
                ]}
              >

                <Text style={[NewStyles.text10, { flex: 1 }]}>
                  {item?.title}
                </Text>

                <OfflineDownloadControl
                  downloadKey={localPath}
                  downloaded={isDownloaded}
                  color={themeColor0.bgColor(1)}
                  size={22}
                  onPress={() => {
                    if (canDownloadPath(localPath)) downloadHandler(item, index);
                    else navigation.navigate('Subscription');
                  }}
                />

                <Text style={[
                  NewStyles.text10,
                  index === videoIndex && { color: themeColor0.bgColor(1) }
                ]}>
                  {index + 1}
                </Text>

              </TouchableOpacity>

            )

          }}
        />

      </ImageBackground>

    </SafeAreaView>

  )

}

export default VideoPlayer
