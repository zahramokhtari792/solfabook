import { View, StyleSheet } from 'react-native';
import { Image } from 'expo-image';

import { useNewStyles } from '../styles/NewStyles';
import { useTranslation } from 'react-i18next';

export default function Loader() {
    const { i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en';
    const NewStyles = useNewStyles(lang);

    return (
        <View style={[styles.animationContainer, NewStyles.center]}>
            <Image
                source={require('../assets/images/cat-metronome-loader.gif')}
                style={styles.loaderImage}
                contentFit="contain"
                autoplay
                accessibilityLabel="Loading"
            />
        </View>
    );
}

const styles = StyleSheet.create({
    animationContainer: {
        flex: 1,
    },
    loaderImage: {
        width: 112,
        height: 150,
    },
});
