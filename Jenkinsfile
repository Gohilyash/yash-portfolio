pipeline {
  agent any

  triggers { pollSCM('H/5 * * * *') }

  parameters {
    string(name: 'ROLLBACK_TO', defaultValue: '', description: 'Build number to go back to. Leave empty for a normal build.')
  }

  environment {
    DOMAIN = '34-93-52-65.sslip.io'
    GRAFANA_PASSWORD = 'not-used-yet'
    TAG = "${params.ROLLBACK_TO ?: env.BUILD_NUMBER}"
  }

  stages {
    stage('Test') {
      when { expression { !params.ROLLBACK_TO } }
      steps {
        sh 'docker run --rm --volumes-from jenkins -u 1000:1000 -e HOME=/tmp -w "$WORKSPACE" node:24-slim sh -c "npm ci && npm test"'
      }
    }

    stage('Build') {
      when { expression { !params.ROLLBACK_TO } }
      steps {
        sh 'docker compose build app'
      }
    }

    stage('Scan') {
      when { expression { !params.ROLLBACK_TO } }
      steps {
        sh 'docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v trivy-cache:/root/.cache ghcr.io/aquasecurity/trivy:0.69.3 image --scanners vuln --severity CRITICAL --ignore-unfixed --exit-code 1 "portfolio-app:$TAG"'
      }
    }

    stage('Deploy') {
      steps {
        sh '''
          docker inspect -f '{{.Config.Image}}' portfolio-app-1 | cut -d: -f2 > .previous
          docker compose up -d --wait --wait-timeout 120 --no-build app
        '''
      }
      post {
        failure {
          sh '''
            echo "Deploy failed. Going back to version $(cat .previous)"
            TAG=$(cat .previous) docker compose up -d --wait --wait-timeout 120 --no-build app
          '''
        }
      }
    }
  }
}