import { FlatList, Text, View } from 'react-native';
import React, { useCallback, useMemo } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNewStyles } from '../../styles/NewStyles';
import FilesProduct from '../../components/FilesProduct';
import CategoriItem from '../category/CategoriItem';
import AlbumCategoryItem from '../albums/AlbumCategoryItem';
import { useTranslation } from 'react-i18next';
import MyFileComponent from '../library/MyFileComponent';
import PodcastItem from '../../components/radio/PodcastItem';
import { useNavigation } from '@react-navigation/native';

const SearchResult = ({ route }) => {
    const params = route?.params;
    const navigation = useNavigation();
    const { t, i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en';
    const NewStyles = useNewStyles(lang);

    const sections = useMemo(
        () => params?.data?.filter(section => section?.data?.length > 0) ?? [],
        [params?.data],
    );

    const openPodcast = useCallback(podcast => {
        navigation.navigate('PodcastDetails', {
            podcastId: podcast?.id,
            podcast,
            autoPlayRequestId: Date.now(),
        });
    }, [navigation]);

    const renderCard = (item, type) => {
        switch (type) {
            case 'file':
                return <FilesProduct type="vertical" item={item} explore />;

            case 'category':
                return <CategoriItem item={item} />;

            case 'album_category':
                return <AlbumCategoryItem item={item} />;

            case 'my_file':
            case 'my_album':
                return <MyFileComponent showTrash={false} item={item.file} />;

            default:
                return null;
        }
    };

    const renderPodcast = useCallback(({ item }) => (
        <PodcastItem podcast={item} onPress={openPodcast} />
    ), [openPodcast]);

    const renderSection = ({ item }) => (
        <View style={{ marginBottom: 20 }}>
            <View style={{ paddingHorizontal: '5%', marginBottom: 8 }}>
                <Text style={NewStyles.text10}>{t(item.title)}</Text>
            </View>

            {item.type === 'podcast' ? (
                <FlatList
                    data={item.data}
                    renderItem={renderPodcast}
                    keyExtractor={podcast => `podcast-${podcast.id}`}
                    scrollEnabled={false}
                    style={{paddingHorizontal: '5%'}}
                    contentContainerStyle={{ paddingHorizontal: '5%' }}
                />
            ) : (
                <FlatList
                    data={item.data}
                    numColumns={2}
                    keyExtractor={(result, index) => `${item.type}-${result?.id ?? index}`}
                    scrollEnabled={false}
                    columnWrapperStyle={{
                        justifyContent: 'center',
                        gap: 14,
                    }}
                    renderItem={({ item: subItem }) => (
                        <View style={{ marginBottom: 10 }}>
                            {renderCard(subItem, item.type)}
                        </View>
                    )}
                />
            )}
        </View>
    );

    return (
        <SafeAreaView edges={{ top: 'off', bottom: 'additive' }} style={NewStyles.container}>
            <View style={{ paddingVertical: 15 }}>
                <Text style={[NewStyles.title10, { textAlign: 'center' }]}>
                    {t('Search results in')} <Text style={NewStyles.title}>{params?.search}</Text>
                </Text>
            </View>

            <FlatList
                data={sections}
                keyExtractor={section => String(section.id)}
                renderItem={renderSection}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 40 }}
            />
        </SafeAreaView>
    );
};

export default SearchResult;
