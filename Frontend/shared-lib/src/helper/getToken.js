export const getToken = () => {
    try {
        // localStorage is what login and refresh write. sessionStorage can keep
        // an older JWT and must not win after a refresh.
        return (
            localStorage.getItem('access_token')
            || localStorage.getItem('userJWT')
            || sessionStorage.getItem('access_token')
            || ''
        );
    } catch (_) {
        return '';
    }
};