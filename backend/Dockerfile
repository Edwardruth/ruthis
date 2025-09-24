FROM php:8.2-fpm

# system deps
RUN apt-get update && apt-get install -y \
    git zip unzip libpng-dev libonig-dev libxml2-dev libzip-dev pkg-config curl \
  && rm -rf /var/lib/apt/lists/*

# PHP extensions
RUN docker-php-ext-install pdo_mysql mbstring exif pcntl bcmath gd sockets zip

# MongoDB driver
RUN pecl install mongodb \
  && docker-php-ext-enable mongodb

# composer (copy from official composer image)
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /var/www/html

# copy application code
COPY . /var/www/html

ENV COMPOSER_ALLOW_SUPERUSER=1

# install PHP deps if composer.json exists
RUN if [ -f composer.json ]; then composer install --no-interaction --prefer-dist --optimize-autoloader; fi

# ensure runtime folders exist and correct ownership
RUN mkdir -p storage bootstrap/cache || true \
  && chown -R www-data:www-data /var/www/html/storage /var/www/html/bootstrap/cache || true

# Copy PHP-FPM configuration
COPY docker/php-fpm/php-fpm.conf /usr/local/etc/php-fpm.d/www.conf

EXPOSE 9000

CMD ["php-fpm"]

