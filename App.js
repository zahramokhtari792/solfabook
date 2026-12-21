import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme, createNavigationContainerRef, createStaticNavigation } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import i18n from 'i18next';
import { I18nextProvider, initReactI18next, useTranslation } from 'react-i18next';
import en from './assets/locales/en.json';
import fa from './assets/locales/fa.json';
import { useFonts } from 'expo-font';
import { Provider } from 'react-redux';
import store from './store';
import Landing from './screens/Landing';
import MainLayout from './screens/MainLayout';
import PodCategory from './screens/radio/PodCategory';
import Podcasts from './screens/radio/Podcasts';
import PodcastDetails from './screens/radio/PodcastDetails';
import FavoritePodcasts from './screens/radio/FavoritePodcasts';
import { GlobalAudioProvider } from './providers/GlobalAudioProvider';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import SubCategories from './screens/category/SubCategories';
import Categories from './screens/category/Categories';
import AllFiles from './screens/explore/AllFiles';
import Account from './screens/account/Account';
import BackHeader from './components/BackHeader';
import { LoginProvider } from './context/LoginProvider';
import LoginModal from './screens/auth/LoginModal';
import ProfileCompletionGate from './components/ProfileCompletionGate';
import Profile from './screens/account/Profile';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import Transactions from './screens/account/Transactions';
import { SearchProvider } from './context/SearchProvider';
import Decrease from './screens/account/Decrease';
import Settings from './screens/account/Settings';
import ChangePassword from './screens/account/ChangePassword';
import ActiveDevice from './screens/account/ActiveDevice';
import { themeColor4 } from './theme/Color';
import FileDetail from './screens/explore/FileDetail';
import OnlineSubscriptionContent from './screens/explore/OnlineSubscriptionContent';
import ShowFileByWho from './screens/explore/ShowFileByWho';
import PublisherProfile from './screens/explore/PublisherProfile';
import MoreAboutFile2 from './screens/explore/MoreAboutFile2';
import FullDescription from './screens/explore/FullDescription';
import MoreAboutFile from './screens/explore/MoreAboutFile';
import PDFReader from './screens/library/PDFReader';
import MusicPlayer from './screens/library/MusicPlayer';
import VideoPlayer from './screens/library/VideoPlayer';
import PictureAudio from './screens/library/PictureAudio';
import AlbumDetail from './screens/albums/AlbumDetail';
import SamplePDFReader from './screens/explore/SamplePDFReader';
import AlbumTab from './screens/albums/AlbumTab';
import AllAlbums from './screens/albums/AllAlbums';
import Dictionary from './screens/dictionary/Dictionary';
import WordDetail from './screens/dictionary/WordDetail';
import Subscription from './screens/dictionary/Subscription';
import BookmarkedWords from './screens/account/BookmarkedWords';
import SearchModal from './screens/explore/SearchModal';
import SearchResult from './screens/explore/SearchResult';
import MusicalInstrumentIntro from './screens/musicalinstrument/MusicalInstrumentIntro';
import MusicalInstrument from './screens/musicalinstrument/MusicalInstrument';
import InstrumentDetail from './screens/musicalinstrument/InstrumentDetail';
import TermsAndConditions from './screens/resources/TermsAndConditions';
import PrivacyPolicy from './screens/resources/PrivacyPolicy';
import AboutUs from './screens/resources/AboutUs';
import Contact from './screens/resources/Contact';
import Blog from './screens/resources/Blog';
import PDFReaderWebView from './screens/library/PDFReaderWebView';
import { useEffect, useMemo } from 'react';
import * as ScreenOrientation from 'expo-screen-orientation';
import makeStyles from './styles/NewStyles';
import Language from './screens/account/Language';
import UpdateModal from './components/UpdateModal';
import { useVersionCheckContext, VersionCheckProvider } from './context/VersionCheckContext';
import AlbumCart from './screens/albums/AlbumCart';
import ar from './assets/locales/ar.json';
import ckb from './assets/locales/ckb.json';
import tr from './assets/locales/tr.json';
import PDFReaderScreen from './screens/library/PDFReaderScreen';
import { useInternetStatus } from './hooks/useInternetStatus';
import OfflineStack from './screens/offline/OfflineStack';
import { QueryClientProvider } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { queryClient } from './lib/queryClient';
import { persister, shouldPersistQuery } from './lib/persister';
import { ThemeProvider, useAppTheme } from './context/ThemeProvider';
import OfflineSubscriptionProvider, { withOfflineSubscription } from './components/OfflineSubscriptionProvider';
import RewardedSubscriptionSync from './components/RewardedSubscriptionSync';


const rewardedSubscriptionNavigationRef = createNavigationContainerRef();

// Keep the existing NewStyles layout while letting the root background follow the theme.
function ThemedSafeArea({ style, children }) {
  const { colors } = useAppTheme();
  return (
    <SafeAreaView mode='padding' edges={{ top: 'maximum', bottom: 'off' }} style={[style, { backgroundColor: colors.background }]}>
      {children}
    </SafeAreaView>
  );
}

// Match the navigator background to the current theme; preserve its other default colors.
function ThemedNavigationContainer({ children }) {
  const { colors, isDark } = useAppTheme();
  const navigationTheme = useMemo(() => isDark ? {
    ...DarkTheme,
    colors: {
      ...DarkTheme.colors,
      primary: colors.primaryText,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
    },
  } : {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: colors.background,
    },
  }, [colors, isDark]);

  return <NavigationContainer ref={rewardedSubscriptionNavigationRef} theme={navigationTheme}>{children}</NavigationContainer>;
}

function VersionCheckModal() {
  const { updateInfo, showModal, closeModal } = useVersionCheckContext();


  if (!updateInfo || !showModal) return null;

  return (
    <UpdateModal
      visible={showModal}
      onClose={closeModal}
      updateInfo={updateInfo}
    />
  );
}

i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      fa: { translation: fa },
      ar: { translation: ar },
      ckb: { translation: ckb },
      tr: { translation: tr },
    },
    lng: 'fa',
    fallbackLng: 'fa',
    interpolation: { escapeValue: false },
  });

const OfflinePDFReader = withOfflineSubscription(PDFReader, { paidContent: true });
const OfflineMusicPlayer = withOfflineSubscription(MusicPlayer, { paidContent: true });
const OfflineVideoPlayer = withOfflineSubscription(VideoPlayer, { paidContent: true });
const OfflinePictureAudio = withOfflineSubscription(PictureAudio, { paidContent: true });
const OfflineLibrary = withOfflineSubscription(OfflineStack, { library: true });
const OfflinePodcastDetails = withOfflineSubscription(PodcastDetails);
const Stack = createNativeStackNavigator();
export default function App() {
  // Allow landscape only when a player explicitly requests it.
  // Keep the rest of the application portrait, as before.
  useEffect(() => {
    if (Platform.OS !== 'web') {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP)
        .catch((error) => console.warn('Initial portrait lock failed', error));
    }
  }, []);

  const [loaded, error] = useFonts({
    'DimaShekasteh': require('./assets/fonts/DimaShekasteh.ttf'),
    'iransans': require('./assets/fonts/iransans.ttf'),
    'VazirThin': require('./assets/fonts/VazirThin.ttf'),
    'VazirBold': require('./assets/fonts/Vazirmatn-Bold.ttf'),
  });
  const { i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'fa';

  const NewStyles = useMemo(() => makeStyles(lang), [lang]);
  if (!loaded && !error) {
    return null;
  }
  return (

    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <GlobalAudioProvider>
          <ThemedSafeArea style={NewStyles.container}>
          <PersistQueryClientProvider
            client={queryClient}
            persistOptions={{
              persister: persister,
              maxAge: Infinity, 
              buster: 'v1_cache',
              dehydrateOptions: { shouldDehydrateQuery: shouldPersistQuery },
            }}
          >
            <I18nextProvider i18n={i18n}>
              <ThemedNavigationContainer>
                <KeyboardProvider>
                  <Provider store={store}>
                    <OfflineSubscriptionProvider>
                    <RewardedSubscriptionSync navigationRef={rewardedSubscriptionNavigationRef} />
                    <VersionCheckProvider>
                      <LoginProvider>
                        <SearchProvider>
                          <ProfileCompletionGate>
                          <Stack.Navigator>
                            <Stack.Screen name='Landing' component={Landing} options={{ headerShown: false, gestureEnabled: false }} />
                            <Stack.Screen name='MainLayout' component={MainLayout} options={{ headerShown: false, gestureEnabled: false, headerShadowVisible: false }} />
                            <Stack.Screen name='PodCategory' component={PodCategory} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='Podcasts' component={Podcasts} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='PodcastDetails' component={OfflinePodcastDetails} getId={({ params }) => { const id = params?.podcastId ?? params?.podcast?.id; return id == null ? undefined : String(id); }} options={{ headerShown: false }} />
                            <Stack.Screen name='FavoritePodcasts' component={FavoritePodcasts} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='Categories' component={Categories} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='Language' component={Language} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='TermsAndConditions' component={TermsAndConditions} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='Blog' component={Blog} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='Contact' component={Contact} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='PrivacyPolicy' component={PrivacyPolicy} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='AboutUs' component={AboutUs} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='AlbumTab' component={AlbumTab} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='Account' component={Account} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='Profile' component={Profile} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='AllFiles' component={AllFiles} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='Transactions' component={Transactions} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='Decrease' component={Decrease} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='Settings' component={Settings} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='FileDetail' component={FileDetail} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='AlbumCart' component={AlbumCart} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='ChangePassword' component={ChangePassword} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='ShowFileByWho' component={ShowFileByWho} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='PublisherProfile' component={PublisherProfile} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='MoreAboutFile2' component={MoreAboutFile2} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='PDFReader' component={OfflinePDFReader} options={{ headerShown: false }} />
                            <Stack.Screen name='PDFReaderWebView' component={PDFReaderWebView} options={{ headerShown: false }} />
                            <Stack.Screen name='PDFReaderScreen' component={PDFReaderScreen} options={{ headerShown: false }} />
                            <Stack.Screen name='PictureAudio' component={OfflinePictureAudio} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='AlbumDetail' component={AlbumDetail} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='OnlineSubscriptionContent' component={OnlineSubscriptionContent} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='AllAlbums' component={AllAlbums} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='Dictionary' component={Dictionary} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='WordDetail' component={WordDetail} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='Subscription' component={Subscription} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='BookmarkedWords' component={BookmarkedWords} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='SearchResult' component={SearchResult} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='MusicalInstrumentIntro' component={MusicalInstrumentIntro} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='MusicalInstrument' component={MusicalInstrument} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='InstrumentDetail' component={InstrumentDetail} options={{ header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='MusicPlayer' component={OfflineMusicPlayer} options={{ header: () => { return (<BackHeader transparent={true} />) } }} />
                            <Stack.Screen name='VideoPlayer' component={OfflineVideoPlayer} options={{ header: () => { return (<BackHeader transparent={true} />) } }} />
                            <Stack.Screen name='OfflineStack' component={OfflineLibrary} options={{ headerShown: false }} />
                            <Stack.Screen name='ActiveDevice' component={ActiveDevice} options={
                              Platform.OS != 'web' ? {
                                headerShown: false,
                                presentation: 'formSheet',
                                sheetGrabberVisible: true,
                                sheetCornerRadius: 25,
                                sheetAllowedDetents: [0.25, 0.5, 0.75],
                                contentStyle: {
                                  backgroundColor: themeColor4.bgColor(1),
                                },
                              } : { header: () => { return (<BackHeader />) } }} />
                            <Stack.Screen name='MoreAboutFile' component={MoreAboutFile} options={{
                              header: () => { return (<BackHeader />) }
                            }} />
                            <Stack.Screen name='FullDescription' component={FullDescription} options={{
                              header: () => { return (<BackHeader />) }
                            }} />
                            <Stack.Screen name='SamplePDFReader' component={SamplePDFReader} options={{
                              header: () => { return (<BackHeader />) }
                            }} />

                          </Stack.Navigator>
                          <LoginModal />
                          <SearchModal />
                          </ProfileCompletionGate>
                        </SearchProvider>
                      </LoginProvider>
                      <VersionCheckModal />
                    </VersionCheckProvider>
                    </OfflineSubscriptionProvider>
                  </Provider>
                </KeyboardProvider>
              </ThemedNavigationContainer>
            </I18nextProvider>
          </PersistQueryClientProvider>
          </ThemedSafeArea>
          </GlobalAudioProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
