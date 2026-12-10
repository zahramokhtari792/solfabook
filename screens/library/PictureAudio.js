import OfflineDownloadControl from '../../components/OfflineDownloadControl';
import { useNavigation } from '@react-navigation/native';
import { useInternetStatus } from '../../hooks/useInternetStatus';
import { useOfflineSubscription } from '../../components/OfflineSubscriptionProvider';
import { downloadLibraryFile } from '../../services/offlineDownloadJobs';
import { useOfflineDownloadRevision } from '../../hooks/useOfflineDownloads';
import {
  ActivityIndicator,
  Image,
  Text,
  View,
  TouchableOpacity
} from 'react-native'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import axios from 'axios'
import { dlUrl, uri } from './../../services/URL'
import { useSelector } from 'react-redux'
import Loader from '../../components/Loader'
import { useNewStyles } from '../../styles/NewStyles'
import AudioPlayer from '../../components/AudioPlayer'
import ModalPlayer from './ModalPlayer'
import AlbumIcon from '../../assets/svg/AlbumIcon'
import { themeColor0 } from '../../theme/Color'
import { CaptureProtection } from '../../helpers/CaptureProtection'
import { useTranslation } from 'react-i18next'
import * as FileSystem from 'expo-file-system/legacy'
import { useQuery } from '@tanstack/react-query'
import LibraryFileLoadError from '../../components/LibraryFileLoadError'
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSubscriptionContentView } from '../../services/useSubscriptionContentView';

const PictureAudio = ({ route }) => {

  const id = route?.params?.id

  const { i18n, t } = useTranslation()
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en'

  const NewStyles = useNewStyles(lang)

  const userToken = useSelector(state => state.auth?.token)
  const { cacheDirectory, filterData, canDownloadPath } = useOfflineSubscription();
  const navigation = useNavigation();
  const isOnline = useInternetStatus();
  useSubscriptionContentView(id, userToken);

  const [musicIndex, setMusicIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [visible, setVisible] = useState(false)

  const [downloadedTracks, setDownloadedTracks] = useState({})
  const [preferLocalMap, setPreferLocalMap] = useState({})
  const [initialLocalUri, setInitialLocalUri] = useState(null)
  const [initialSourceType, setInitialSourceType] = useState('remote')
  const [initialReady, setInitialReady] = useState(false)

  const downloadRevision = useOfflineDownloadRevision()

  /* ---------------- Screen protection ---------------- */

  useEffect(() => {

    CaptureProtection.prevent()

    return () => CaptureProtection.allow()

  }, [])

  /* ---------------- React Query ---------------- */

  const fetchFiles = async () => {

    const res = await axios.post(
      `${uri}/fetchFiles`,
      { id },
      { headers: { Authorization: `Bearer ${userToken}` } }
    )

    if (!res?.data?.file_image?.some(item => item?.file_path) && !res?.data?.file_audio?.some(item => item?.file_path)) {
      throw new Error('فایل تصویری یا صوتی این مورد روی سرور در دسترس نیست.');
    }

    return {
      image: res?.data?.file_image ?? [],
      audio: res?.data?.file_audio ?? []
    }

  }

  const { data, isLoading, isError, error, refetch } = useQuery({

    queryKey: ['picture-audio', id, userToken],
    queryFn: fetchFiles,

    enabled: !!id && !!userToken,

    staleTime: 1000 * 60 * 5,
    gcTime: Infinity,

    networkMode: 'offlineFirst',
    retry: false,

    refetchOnMount: isOnline ? 'always' : false,
    refetchOnWindowFocus: false

  })

  const accessibleData = useMemo(() => isOnline === false ? filterData(['picture-audio', id, userToken], data) : data, [isOnline, data, filterData]);
  const imageData = useMemo(() => accessibleData?.image ?? [], [accessibleData])
  const audio = useMemo(() => accessibleData?.audio ?? [], [accessibleData])
  const image = imageData[0];
  const imageDownloadKey = image?.file_path
    ? cacheDirectory(id, image.id, 'image') + image.id + '_' + image.file_path.split('/').pop()
    : null;
  const [localImageUri, setLocalImageUri] = useState(null);

  useEffect(() => {
    let live = true;
    setLocalImageUri(null);
    if (imageDownloadKey) {
      Promise.all([FileSystem.getInfoAsync(imageDownloadKey), FileSystem.getInfoAsync(imageDownloadKey + '.complete')])
        .then(([info, marker]) => {
          if (live && info.exists && info.size > 0 && marker.exists) setLocalImageUri(info.uri);
        }).catch(() => {});
    }
    return () => { live = false; };
  }, [imageDownloadKey, downloadRevision]);

  const downloadImage = async () => {
    if (!imageDownloadKey || !canDownloadPath(imageDownloadKey)) return;
    try {
      const result = await downloadLibraryFile(encodeURI(dlUrl + '/' + image.file_path), imageDownloadKey,
        { markerPath: imageDownloadKey + '.complete' });
      setLocalImageUri(result.uri);
    } catch {}
  };
  useEffect(() => {
    if (musicIndex >= audio.length) { setPlaying(false); setMusicIndex(0); }
  }, [audio.length, musicIndex]);

  /* ---------------- Local file helpers ---------------- */

  const getPaths = (item, index) => {

    const trackId = item?.id ?? item?.file_gallery_id ?? index

    const dir = cacheDirectory(id, item?.id ?? item?.file_gallery_id, 'audio')

    const fileName = item?.file_path?.split('/').pop()

    const localPath = `${dir}${trackId}_${fileName}`
    const donePath = `${localPath}.complete`

    return { trackId, dir, localPath, donePath }

  }

  const isValid = async (localPath, donePath) => {

    const info = await FileSystem.getInfoAsync(localPath)
    const done = await FileSystem.getInfoAsync(donePath)

    return info.exists && done.exists

  }

  /* ---------------- Scan downloaded tracks ---------------- */

  useEffect(() => {

    if (!audio.length) return

    let active = true

    const run = async () => {

      const map = {}

      for (let i = 0; i < audio.length; i++) {

        const { trackId, localPath, donePath } = getPaths(audio[i], i)

        const valid = await isValid(localPath, donePath)

        if (valid) map[trackId] = true

      }

      if (active) setDownloadedTracks(prev => {
        const keys = Object.keys(map);
        return keys.length === Object.keys(prev).length && keys.every(key => prev[key] === map[key]) ? prev : map;
      })

    }

    run().catch(() => {})
    return () => { active = false }

  }, [audio, downloadRevision])

  /* ---------------- Initial source ---------------- */

  const currentTrackDownloaded = !!downloadedTracks[getPaths(audio[musicIndex], musicIndex).trackId];

  useEffect(() => {

    if (!audio.length) return

    let active = true

    setInitialReady(false)

    const run = async () => {

      const current = audio[musicIndex]

      if (!current) return

      const { trackId, localPath, donePath } = getPaths(current, musicIndex)

      if (currentTrackDownloaded) {

        const valid = await isValid(localPath, donePath)

        if (active && valid) {

          setInitialLocalUri(localPath)
          setInitialSourceType('local')
          setInitialReady(true)

          return

        }

      }

      if (active) {

        setInitialLocalUri(null)
        setInitialSourceType('remote')
        setInitialReady(true)

      }

    }

    run()

    return () => { active = false }

  }, [audio, musicIndex, currentTrackDownloaded])

  /* ---------------- Download ---------------- */

  const downloadTrack = async (item, index) => {
    if (!item?.file_path) return;
    const { trackId, localPath, donePath } = getPaths(item, index);
    try {
      await downloadLibraryFile(encodeURI(`${dlUrl}/${item.file_path}`), localPath, { markerPath: donePath });
      setDownloadedTracks(prev => ({ ...prev, [trackId]: true }));
      // A picture-and-audio purchase should also retain its companion image.
      if (imageDownloadKey && !localImageUri) await downloadImage();
    } catch {}
  }

  if (isLoading && !data) {
    return <Loader />
  }
  if ((isError && !data) || (data && !audio.length && !imageData.length)) {
    return <LibraryFileLoadError error={error || new Error('محتوای آفلاین در دسترس نیست.')} onRetry={refetch} />
  }

  /* ---------------- UI ---------------- */

  return (

    <SafeAreaView edges={{top:'additive', bottom:'additive'}} style={NewStyles.container}>

      {audio.length > 0 && (

        <View>

          <TouchableOpacity
            style={{
              padding: 5,
              marginHorizontal: 15,
              marginTop: 5,
              alignSelf: 'flex-end'
            }}
            onPress={() => setVisible(true)}
          >
            <AlbumIcon color={themeColor0.bgColor(1)} />
          </TouchableOpacity>

          <Text style={[NewStyles.text10, { textAlign: 'center', marginTop: 10 }]}>
            {audio[musicIndex]?.title}
          </Text>

          {initialReady ? (

            <AudioPlayer
              audio={audio}
              libraryFileId={id}
              playing={playing}
              setPlaying={setPlaying}
              index={musicIndex}
              setIndex={setMusicIndex}
              preferLocalMap={preferLocalMap}
              downloadedTracks={downloadedTracks}
              initialLocalUri={initialLocalUri}
              initialSourceType={initialSourceType}
              artworkUri={localImageUri || (image?.file_path ? `${dlUrl}/${image.file_path}` : undefined)}
            />

          ) : (

            <ActivityIndicator size="large" color={themeColor0.bgColor(1)} />

          )}

        </View>

      )}

      {imageDownloadKey && (!audio.length || (Object.keys(downloadedTracks).length > 0 && !localImageUri)) && (
        <OfflineDownloadControl
          style={{ alignSelf: 'flex-end', marginHorizontal: 15, padding: 5 }}
          downloadKey={imageDownloadKey}
          downloaded={!!localImageUri}
          color={themeColor0.bgColor(1)}
          onPress={() => canDownloadPath(imageDownloadKey) ? downloadImage() : navigation.navigate('Subscription')}
        />
      )}

      <View style={{ flex: 1 }}>

        <Image
          style={{ height: '100%', width: '100%', resizeMode: 'contain' }}
          source={{ uri: localImageUri || (dlUrl + '/' + image?.file_path) }}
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
        downloadedTracks={downloadedTracks}
        onDownloadTrack={downloadTrack}
        getDownloadKey={(item, index) => getPaths(item, index).localPath}
        onPreferLocal={(trackId) =>
          setPreferLocalMap(prev => ({ ...prev, [trackId]: true }))
        }
      />

    </SafeAreaView>

  )

}

export default PictureAudio
