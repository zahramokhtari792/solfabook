import React, { memo, useMemo } from 'react';
import {
    Image,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSelector } from 'react-redux';
import { getThemeColors } from '../../theme/Color';
import { makeStylesByGender } from '../../styles/NewStyles';
import { imageUriDl } from '../../services/URL';

const PodCategoryItem = ({ category, onPress, }) => {
    const user = useSelector(state => state?.user?.data);

    const NewStyles = useMemo(() => makeStylesByGender(user?.gender, 'fa'), [user?.gender]);

    const colorPallet = useMemo(() => getThemeColors(user?.gender), [user?.gender]);

    const style = useMemo(() => makeLocalStyles(colorPallet), [colorPallet]);


    const podcastCount =
        category?.podcasts_count ??
        category?.podcast_count ??
        null;


    return (
        <TouchableOpacity onPress={() => onPress?.(category)}>
            <View style={[NewStyles.row, { gap: 10 }]}>
                <View style={[{ height: 60, width: 60, backgroundColor: colorPallet.themeColor1.bgColor(1) }, NewStyles.border100]}>
                    <Image
                        source={{ uri: `${imageUriDl}/${category.image_url}` }}
                        style={style.image}
                        resizeMode="cover"
                    />
                </View>
                <Text style={NewStyles.title}> {category.title} </Text>
            </View>

        </TouchableOpacity>
    );
};

export default memo(PodCategoryItem);



const makeLocalStyles = colorPallet =>
    StyleSheet.create({
        image: {
            height: 65,
            width: 65,
        }

    });